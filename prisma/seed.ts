// Base setup. Safe to run many times. Makes:
// - the 4 ready-made roles (and keeps their permissions up to date)
// - the first super admin (from .env)
// - the "Cash" payment type
// - the loyalty starting numbers (off)
// The real system starts empty: no countries, branches or shipments.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { READY_ROLES } from "../src/lib/permissions";
import { DEFAULT_LOYALTY } from "../src/lib/loyalty";
import { adminPasswordProblem } from "../src/lib/https";

const db = new PrismaClient();

export async function baseSeed() {
  for (const r of READY_ROLES) {
    await db.role.upsert({
      where: { key: r.key },
      create: { ...r, builtIn: true },
      update: r.key === "super_admin" ? { permissions: r.permissions, isSuperAdmin: true, allBranches: true } : {},
    });
  }
  // Loyalty rewards: starting numbers (every 10th shipment; Bronze 10%, Silver 15%, Gold 20%). Off until the owner turns it on.
  // Never changes what the owner already saved.
  await db.setting.upsert({
    where: { key: "loyalty" },
    create: { key: "loyalty", value: DEFAULT_LOYALTY as never },
    update: {},
  });
  const cash = await db.paymentType.findFirst({ where: { kind: "CASH", countryId: null } });
  if (!cash) await db.paymentType.create({ data: { name: "Cash", kind: "CASH", needsPhoto: false } });

  const phone = process.env.SUPERADMIN_PHONE;
  const password = process.env.SUPERADMIN_PASSWORD;
  const anySuper = await db.user.findFirst({ where: { role: { key: "super_admin" } } });
  if (!anySuper) {
    if (!phone || !password) {
      console.log("No super admin yet. Set SUPERADMIN_PHONE and SUPERADMIN_PASSWORD in .env and run again.");
    } else if (adminPasswordProblem()) {
      // Only when the first super admin is made. A system that already has one is never stopped here.
      console.error(`The super admin was NOT made: ${adminPasswordProblem()}`);
      process.exitCode = 1;
    } else {
      const role = await db.role.findUniqueOrThrow({ where: { key: "super_admin" } });
      await db.user.create({
        data: {
          name: process.env.SUPERADMIN_NAME || "Super Admin",
          phone,
          passwordHash: await bcrypt.hash(password, 10),
          roleId: role.id,
        },
      });
      console.log(`Super admin made. Phone: ${phone}`);
    }
  }
}

if (require.main === module) {
  baseSeed()
    .then(() => console.log("Base setup done."))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => db.$disconnect());
}
