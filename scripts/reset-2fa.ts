// Lost phone of the SUPER ADMIN: run on the server
//   npm run reset-2fa -- +251900000000
// The super admin then sets up the authenticator app again at the next login.
import { PrismaClient } from "@prisma/client";

const phone = process.argv[2];
if (!phone) {
  console.error("Please give the phone number, for example: npm run reset-2fa -- +251900000000");
  process.exit(1);
}
const db = new PrismaClient();

async function main() {
  const u = await db.user.findUnique({ where: { phone } });
  if (!u) {
    console.error(`No account with phone ${phone}. Use the full number with +country code.`);
    process.exit(1);
  }
  await db.user.update({
    where: { id: u.id },
    data: { totpSecret: null, totpOnAt: null, totpLastStep: 0, backupCodes: [] },
  });
  await db.session.deleteMany({ where: { userId: u.id } });
  await db.activityLog
    .create({
      data: {
        userName: "Server command",
        action: "user.2fa_reset",
        entity: "user",
        entityId: u.id,
        summary: `Reset the authenticator app of ${u.name} (server command)`,
      },
    })
    .catch(() => null);
  console.log(`Done. ${u.name} will set up the authenticator app again at the next login.`);
}

main().finally(() => db.$disconnect());
