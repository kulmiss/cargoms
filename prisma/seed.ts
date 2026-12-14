// Base setup. Safe to run many times. Makes:
// - the 4 ready-made roles (and keeps their permissions up to date)
// - the first super admin (from .env)
// - the "Cash" payment type
// The real system starts empty: no countries, branches or shipments.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { READY_ROLES } from "../src/lib/permissions";

const db = new PrismaClient();

export async function baseSeed() {
  for (const r of READY_ROLES) {
    await db.role.upsert({
      where: { key: r.key },
      create: { ...r, builtIn: true },
      update: r.key === "super_admin" ? { permissions: r.permissions, isSuperAdmin: true, allBranches: true } : {},
    });
  }
  const cash = await db.paymentType.findFirst({ where: { kind: "CASH", countryId: null } });
  if (!cash) await db.paymentType.create({ data: { name: "Cash", kind: "CASH", needsPhoto: false } });

  const phone = process.env.SUPERADMIN_PHONE;
  const password = process.env.SUPERADMIN_PASSWORD;
  const anySuper = await db.user.findFirst({ where: { role: { key: "super_admin" } } });
  if (!anySuper) {
    if (!phone || !password) {
      console.log("No super admin yet. Set SUPERADMIN_PHONE and SUPERADMIN_PASSWORD in .env and run again.");
    } else {
      const role = await db.role.findUniqueOrThrow({ where: { key: "super_admin" } });
      await db.user.create({
        data: { name: process.env.SUPERADMIN_NAME || "Super Admin", phone, passwordHash: await bcrypt.hash(password, 10), roleId: role.id },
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
