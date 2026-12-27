// Watchdog: late items, strange activity, system health, old items archive.
import { cleanOldForms } from "@/lib/once";
import { cleanOldGuesses } from "@/modules/tracking/guard";
import { db } from "@/lib/db";
import { SESSION_DAYS } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { addAlert } from "@/lib/alerts";
import { backupStatus } from "@/lib/backup";
import { dayKey } from "@/lib/dates";
import { logActivity } from "@/lib/activity";
import { takeStats } from "@/lib/health";
import { round2, toNum } from "@/lib/money";
import { sendTelegram, telegramReady } from "@/modules/outside-alerts/telegram";
import { many } from "@/lib/plural";

const ACTIVE = ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] as const;
const DEFAULT_HOURS = 72; // used when a route has too little history

/** Normal time (median hours from saved to ready) for each route, last 60 days. */
export async function routeTimes() {
  const rows = await db.$queryRaw<{ f: string; t: string; hours: number; n: bigint }[]>`
    SELECT "fromCityId" AS f, "toCityId" AS t,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM ("readyAt" - "createdAt")) / 3600)::float AS hours, count(*) AS n
    FROM "Shipment" WHERE "readyAt" IS NOT NULL AND "readyAt" > now() - interval '60 days' GROUP BY 1, 2`;
  const m = new Map<string, number>();
  for (const r of rows) if (Number(r.n) >= 5) m.set(`${r.f}|${r.t}`, r.hours);
  return m;
}

/**
 * Saves when the normal time ended, for late items that do not have it yet (new ones, and items from before this was
 * added). It is saved one time, so the late time on the screen does not jump when the normal time of a route changes.
 */
async function saveNormalEnd(normal: Map<string, number>) {
  const where = { status: { in: [...ACTIVE] }, lateAlertAt: { not: null }, normalEndAt: null };
  const routes = await db.shipment.groupBy({ by: ["fromCityId", "toCityId"], where });
  for (const { fromCityId, toCityId } of routes) {
    const ms = Math.round((normal.get(`${fromCityId}|${toCityId}`) ?? DEFAULT_HOURS) * 36e5);
    const ids = (await db.shipment.findMany({ where: { ...where, fromCityId, toCityId }, select: { id: true } })).map(
      (x) => x.id,
    );
    await db.$executeRaw`
      UPDATE "Shipment" SET "normalEndAt" = "createdAt" + ${ms}::float8 * interval '1 millisecond' WHERE id = ANY(${ids})`;
  }
}

/** Marks items that are slower than normal and tells the branches. */
export async function lateCheck() {
  if (!(await isOn("late_alerts"))) return "off";
  const s = await getSettings();
  const normal = await routeTimes();
  const open = await db.shipment.findMany({
    where: { status: { in: [...ACTIVE] }, lateAlertAt: null, archived: false },
    select: {
      id: true,
      code: true,
      createdAt: true,
      fromCityId: true,
      toCityId: true,
      originBranchId: true,
      destBranchId: true,
    },
  });
  const now = Date.now();
  const late = open.filter((x) => {
    const limit = (normal.get(`${x.fromCityId}|${x.toCityId}`) ?? DEFAULT_HOURS) * s.lateFactor;
    return (now - x.createdAt.getTime()) / 36e5 > Math.max(limit, 6);
  });
  if (late.length)
    await db.shipment.updateMany({ where: { id: { in: late.map((x) => x.id) } }, data: { lateAlertAt: new Date() } });
  await saveNormalEnd(normal);
  if (!late.length) return "0 late";
  const byBranch = new Map<string, string[]>();
  for (const x of late)
    for (const b of new Set([x.originBranchId, x.destBranchId])) byBranch.set(b, [...(byBranch.get(b) ?? []), x.code]);
  const day = dayKey(new Date(), "UTC");
  const names = new Map(
    (await db.branch.findMany({ where: { id: { in: [...byBranch.keys()] } }, select: { id: true, name: true } })).map(
      (b) => [b.id, b.name],
    ),
  );
  for (const [branchId, codes] of byBranch) {
    await addAlert({
      type: "late",
      level: "warn",
      branchId,
      permission: "shipments.view",
      key: `late:${branchId}:${day}:${codes[0]}`,
      title: `${names.get(branchId) ?? "Branch"}: ${codes.length} item${codes.length > 1 ? "s are" : " is"} late`,
      body: `Slower than normal: ${codes.slice(0, 8).join(", ")}${codes.length > 8 ? " ..." : ""}`,
      link: "/shipments?status=LATE",
    });
  }
  // The office gets one alert with all branches in it (alertWhere hides the branch ones there).
  // An item is late for two branches: the one that sends and the one that waits for it.
  const list = [...byBranch]
    .map(([id, codes]) => ({ name: names.get(id) ?? "Branch", n: codes.length }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const more = list.length - 8;
  await addAlert({
    type: "late",
    level: "warn",
    permission: "watchdog.view",
    key: `late:all:${day}:${late[0].code}`,
    title: `${late.length} item${late.length > 1 ? "s are" : " is"} late`,
    body: `Slower than normal. Sent from or going to: ${list
      .slice(0, 8)
      .map((x) => `${x.name} (${x.n})`)
      .join(", ")}${more > 0 ? ` and ${many(more, "more branch", "more branches")}` : ""}.`,
    link: "/shipments?status=LATE",
  });
  return `${late.length} late`;
}

/** Looks for strange activity. Runs every 15 minutes, looks back a bit more so nothing is missed. */
export async function watchdogCheck() {
  if (!(await isOn("watchdog"))) return "off";
  const since = new Date(Date.now() - 24 * 36e5);
  const recent = new Date(Date.now() - 30 * 60000);
  const found: string[] = [];
  const perm = "watchdog.view";
  // Money given back, big discounts and locked accounts also go to the owner's phone (Telegram),
  // one time each, when the alert is new. On or off: Settings > Rules.
  const settings = await getSettings();
  const phone = async (isNew: boolean, title: string, body: string) => {
    if (isNew && settings.watchOnTelegram && (await telegramReady()))
      await sendTelegram(`🔔 ${settings.branding.name}: ${title}\n${body}`);
  };

  // 1. Many cancels by one person in a day
  const cancels = await db.activityLog.groupBy({
    by: ["userId", "userName"],
    where: { action: "shipment.cancel", at: { gte: since } },
    _count: true,
  });
  for (const c of cancels)
    if (c._count >= 3) {
      found.push("cancels");
      await addAlert({
        type: "watchdog",
        level: "warn",
        permission: perm,
        key: `wd:cancel:${c.userId}`,
        onceHours: 24,
        title: `Many cancels: ${c.userName}`,
        body: `${c.userName} cancelled ${c._count} items in the last 24 hours.`,
        link: `/activity?userId=${c.userId}`,
      });
    }

  // 2. Big discounts (more than 20%)
  const disc = await db.activityLog.findMany({
    where: { action: "shipment.discount", at: { gte: recent } },
    select: { id: true, userName: true, summary: true, after: true, entityId: true, branchId: true },
  });
  for (const d of disc) {
    const a = (d.after ?? {}) as { discount?: number; subtotal?: number };
    if (a.subtotal && a.discount && a.discount / a.subtotal > 0.2) {
      found.push("discount");
      const title = `Big discount by ${d.userName}`;
      const text = `${Math.round((a.discount / a.subtotal) * 100)}% off. ${d.summary}`;
      const isNew = await addAlert({
        type: "watchdog",
        level: "warn",
        permission: perm,
        key: `wd:disc:${d.id}`,
        onceHours: 24 * 30,
        title,
        body: text,
        link: `/activity?entityId=${d.entityId}`,
      });
      await phone(isNew, title, text);
    }
  }

  // 3. Log in at strange hours (22:00 - 06:00 local time)
  const logins = await db.activityLog.findMany({
    where: { action: "login", at: { gte: recent } },
    select: { id: true, at: true, userName: true, branchId: true, userId: true },
  });
  if (logins.length) {
    const branches = await db.branch.findMany({
      select: { id: true, city: { select: { country: { select: { timeZone: true } } } } },
    });
    for (const l of logins) {
      const tz = branches.find((b) => b.id === l.branchId)?.city.country.timeZone ?? "Africa/Addis_Ababa";
      const hm = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(l.at);
      const h = Number(hm.slice(0, 2));
      if (h >= 22 || h < 6) {
        found.push("night login");
        // once per person per night
        const night = dayKey(new Date(l.at.getTime() + 6 * 36e5), tz);
        await addAlert({
          type: "watchdog",
          level: "info",
          permission: perm,
          key: `wd:login:${l.userId}:${night}`,
          onceHours: 24,
          title: `Log in at night: ${l.userName}`,
          body: `${l.userName} logged in at ${hm} local time.`,
          link: `/activity?userId=${l.userId}`,
        });
      }
    }
  }

  // 4. Money given back (refunds) and price changes after saving
  const refunds = await db.payment.findMany({
    where: { amount: { lt: 0 }, at: { gte: recent } },
    select: { id: true, amount: true, currency: true, userName: true, shipment: { select: { code: true, id: true } } },
  });
  for (const r of refunds) {
    found.push("refund");
    const title = `Money given back: ${r.shipment.code}`;
    const text = `${-round2(toNum(r.amount))} ${r.currency} given back by ${r.userName}.`;
    const isNew = await addAlert({
      type: "watchdog",
      level: "info",
      permission: perm,
      key: `wd:refund:${r.id}`,
      onceHours: 24 * 30,
      title,
      body: text,
      link: `/shipments?q=${r.shipment.code}`,
    });
    await phone(isNew, title, text);
  }
  // Price list changes (money edits)
  const edits = await db.activityLog.findMany({
    where: { action: { in: ["price.update", "price.copy", "price.change_all"] }, at: { gte: recent } },
    select: { id: true, userName: true, summary: true },
  });
  for (const e of edits) {
    found.push("price edit");
    await addAlert({
      type: "watchdog",
      level: "info",
      permission: perm,
      key: `wd:price:${e.id}`,
      onceHours: 24 * 30,
      title: `Prices changed by ${e.userName}`,
      body: e.summary,
      link: "/activity?action=price",
    });
  }

  // 5. Money check with a difference is already sent by the money check. Many wrong passwords:
  const locked = await db.user.findMany({ where: { lockedAt: { gte: recent } }, select: { id: true, name: true } });
  for (const u of locked) {
    found.push("locked");
    const title = `Account locked: ${u.name}`;
    const text = "Too many wrong passwords. Someone may be guessing the password.";
    const isNew = await addAlert({
      type: "watchdog",
      level: "warn",
      permission: perm,
      key: `wd:lock:${u.id}`,
      onceHours: 6,
      title,
      body: text,
      link: "/workers",
    });
    await phone(isNew, title, text);
  }
  return found.length ? found.join(", ") : "all good";
}

/** System health: database speed, slow pages, errors. Every 5 minutes. */
export async function healthCheck() {
  const t0 = Date.now();
  let ok = true;
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    ok = false;
  }
  const dbMs = Date.now() - t0;
  const stats = takeStats();
  const slow = stats.filter((s) => s.ms > 1500);
  const errors = stats.filter((s) => s.status >= 500).length;
  const note = stats.length
    ? `${stats.length} requests, average ${Math.round(stats.reduce((a, s) => a + s.ms, 0) / stats.length)} ms`
    : "no requests";
  if (!ok) return "db down";
  await db.healthCheck.create({ data: { dbMs, ok, slowCount: slow.length, errors, note } });
  if (slow.length)
    await db.requestStat.createMany({
      data: slow.slice(0, 50).map((s) => ({ at: new Date(s.at), path: s.path, ms: s.ms, status: s.status })),
    });
  if (dbMs > 800)
    await addAlert({
      type: "health",
      level: "warn",
      permission: "watchdog.view",
      key: "health:db",
      onceHours: 2,
      title: "The database is slow",
      body: `It took ${dbMs} ms to answer.`,
      link: "/watchdog",
    });
  if (errors >= 5)
    await addAlert({
      type: "health",
      level: "danger",
      permission: "watchdog.view",
      key: "health:errors",
      onceHours: 1,
      title: "Many errors in the system",
      body: `${errors} errors in the last 5 minutes.`,
      link: "/watchdog",
    });
  // Backups: warn when the daily copy did not work, or no good copy for 30 hours.
  const bk = await backupStatus();
  if (bk.state === "failed" || bk.state === "old") {
    await addAlert({
      type: "health",
      level: "danger",
      permission: "watchdog.view",
      key: "health:backup",
      onceHours: 6,
      title: "The daily backup is not working",
      body: bk.lastGoodAt
        ? `The last good backup was ${bk.hoursAgo} hours ago. Please tell your IT person.`
        : "No good backup was found. Please tell your IT person.",
      link: "/watchdog",
    });
  }
  // The second copy (outside the server): warn when it did not work, or no good copy for 30 hours.
  if (bk.copy === "failed" || bk.copy === "old") {
    await addAlert({
      type: "health",
      level: "danger",
      permission: "watchdog.view",
      key: "health:backup-copy",
      onceHours: 6,
      title: "The second backup copy is not working",
      body:
        bk.copyHoursAgo != null
          ? `The backup was not sent to the second place. The last good copy there was ${bk.copyHoursAgo} hours ago. Please tell your IT person.`
          : "The backup was never sent to the second place. Please tell your IT person.",
      link: "/watchdog",
    });
  }
  // keep 30 days
  if (Math.random() < 0.05) {
    const old = new Date(Date.now() - 30 * 864e5);
    await db.healthCheck.deleteMany({ where: { at: { lt: old } } });
    await db.requestStat.deleteMany({ where: { at: { lt: old } } });
    await cleanOldGuesses();
    await cleanOldForms();
    // Logins that ended by themselves (not used for longer than the auto logout time). Before, a row was removed only
    // when the same browser came back, so the list of logins grew for ever. 7 more days, to be on the safe side.
    const { idleLogoutMinutes } = await getSettings();
    if (idleLogoutMinutes > 0)
      await db.session.deleteMany({
        // The driver app has no auto logout.
        where: { app: false, lastSeenAt: { lt: new Date(Date.now() - idleLogoutMinutes * 60_000 - 7 * 864e5) } },
      });
    // Every login ends after 30 days (see lib/auth.ts), also when the auto logout is off.
    await db.session.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - SESSION_DAYS * 864e5) } } });
  }
  return `db ${dbMs} ms, ${note}`;
}

/** Hides items older than 2 years from normal lists (they can still be searched). */
export async function archiveOld() {
  if (!(await isOn("archive"))) return "off";
  const r = await db.shipment.updateMany({
    where: {
      archived: false,
      createdAt: { lt: new Date(Date.now() - 730 * 864e5) },
      status: { in: ["PICKED_UP", "CANCELLED", "RETURNED"] },
    },
    data: { archived: true },
  });
  if (r.count)
    await logActivity({
      action: "shipment.archive",
      entity: "shipment",
      summary: `${r.count} old items were moved to the archive.`,
    });
  return `${r.count} archived`;
}
