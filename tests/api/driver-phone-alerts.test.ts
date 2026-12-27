// Alerts on the phones of drivers, also when the app is closed. Google is FAKE here (fake-twilio.ts).
import { generateKeyPairSync, randomUUID } from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PASSWORD, PHONES, branch, call, login, mustSave } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const KEY = {
  type: "service_account",
  project_id: "cargo-test",
  client_email: "server@cargo-test.iam.gserviceaccount.com",
  private_key: privateKey,
};
const PAGE = "/settings/phone-alerts";
const save = (t: string, key: object | string) =>
  call(t, "PUT", PAGE, { key: typeof key === "string" ? key : JSON.stringify(key) });

let sa = "";
beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
  sa = await login(PHONES.superAdmin);
  await call(sa, "POST", "/features", { key: "driver_app", enabled: true, confirm: true });
});
afterAll(async () => {
  fake.mode = "ok";
  fake.wrongKey = false;
  await call(sa, "DELETE", PAGE);
  await stopFakeTwilio();
});

/** A login of the app, with the address of a phone. */
async function phone(who: string) {
  const r = await call(null, "POST", "/auth/login", { phone: who, password: PASSWORD, app: "driver" });
  const token = r.data.token as string;
  const address = `phone-${randomUUID()}`;
  expect((await call(token, "POST", "/push/phone", { phoneId: address })).status).toBe(200);
  return { token, address };
}
async function newTrip() {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 1 });
  const driver = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleDriver } });
  const b = await call(await login(PHONES.boleManager), "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET100",
    shipmentIds: [s.id],
    driverOutId: driver.id,
  });
  expect(b.status).toBe(200);
  return b.data.batch.code as string;
}
const got = (address: string, code: string) => fake.push.filter((p) => p.fid === address && p.title.includes(code));

describe("the Firebase key in Settings", () => {
  it("only the super admin can see, save or remove it", async () => {
    for (const who of [PHONES.owner, PHONES.boleManager, PHONES.boleDriver]) {
      const t = await login(who);
      expect((await call(t, "GET", PAGE)).status, who).toBe(403);
      expect((await save(t, KEY)).status, who).toBe(403);
      expect((await call(t, "DELETE", PAGE)).status, who).toBe(403);
    }
  });

  it("refuses text that is not a key, and a key Google does not know", async () => {
    for (const bad of ["hello", "{}", JSON.stringify({ ...KEY, project_id: "../../x" }), "null"]) {
      const r = await save(sa, bad);
      expect(r.status, bad).toBe(400);
      expect(r.data.error).toMatch(/not the key file/);
    }
    fake.wrongKey = true;
    expect((await save(sa, KEY)).data.error).toMatch(/Google does not take this key/);
    fake.wrongKey = false;
    const cut = KEY.private_key.slice(0, 200);
    expect((await save(sa, { ...KEY, private_key: cut })).data.error).toMatch(/Google does not take this key/);
    expect((await call(sa, "GET", PAGE)).data.ready).toBe(false);
  });

  it("keeps it locked and never shows it", async () => {
    const r = await save(sa, KEY);
    expect(r.data).toMatchObject({ ready: true, project: "cargo-test" });
    expect(JSON.stringify(r.data)).not.toContain("PRIVATE KEY");
    const row = await testDb.setting.findUniqueOrThrow({ where: { key: "firebase" } });
    expect(JSON.stringify(row.value)).not.toContain("cargo-test");
    const all = await call(sa, "GET", "/settings");
    expect(JSON.stringify(all.data)).not.toContain("keyLocked");
  });
});

describe("the phone rings", () => {
  it("for a new trip, on every phone of this driver, and not on others", async () => {
    await save(sa, KEY);
    const [a, b, other] = [
      await phone(PHONES.boleDriver),
      await phone(PHONES.boleDriver),
      await phone(PHONES.direDriver),
    ];
    const code = await newTrip();
    await vi.waitFor(() => expect([got(a.address, code), got(b.address, code)].map((x) => x.length)).toEqual([1, 1]));
    expect(got(a.address, code)[0]).toMatchObject({
      title: `New trip: ${code}`,
      project: "cargo-test",
      pass: "google-pass",
    });
    expect(got(other.address, code)).toEqual([]);
  });

  it("not after log out, not for the driver who had this phone before, not where the app is deleted", async () => {
    const [gone, left, old] = [
      await phone(PHONES.boleDriver),
      await phone(PHONES.boleDriver),
      await phone(PHONES.boleDriver),
    ];
    await call(left.token, "POST", "/auth/logout");
    const next = await phone(PHONES.direDriver);
    await call(next.token, "POST", "/push/phone", { phoneId: old.address }); // the phone went to another driver
    fake.gonePhones = [gone.address];
    const ok = await phone(PHONES.boleDriver);
    const code = await newTrip();
    await vi.waitFor(() => expect(got(ok.address, code)).toHaveLength(1));
    expect([left, old].flatMap((p) => got(p.address, code))).toEqual([]);
    await vi.waitFor(async () => expect(await testDb.session.count({ where: { pushId: gone.address } })).toBe(0));
    fake.gonePhones = [];
  });

  it("Google is down, or the app is turned off: the trip is saved and the alert is in the app", async () => {
    const p = await phone(PHONES.boleDriver);
    fake.mode = "down";
    const code = await newTrip();
    fake.mode = "ok";
    const list = (await call(p.token, "GET", "/alerts")).data.alerts as { title: string }[];
    expect(list.map((x) => x.title)).toContain(`New trip: ${code}`);
  });

  it("only the app has a phone address", async () => {
    const web = await login(PHONES.boleDriver);
    expect((await call(web, "POST", "/push/phone", { phoneId: "x".repeat(40) })).status).toBe(400);
    const app = await phone(PHONES.boleDriver);
    expect((await call(app.token, "POST", "/push/phone", { phoneId: "short" })).status).toBe(400);
  });
});
