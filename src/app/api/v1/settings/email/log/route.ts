import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { onlySuperAdmin } from "@/modules/email/rules";

const PAGE = 20;

// The sent and failed emails (only the super admin). The words of an email are not sent: they can hold money numbers.
export const GET = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  const q = query(req);
  const page = Math.min(500, Math.max(1, Math.floor(Number(q.get("page")) || 1)));
  const where: Prisma.EmailLogWhereInput = q.get("failed") === "1" ? { status: "FAILED" } : {};
  const [rows, total, failed] = await Promise.all([
    db.emailLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        kind: true,
        to: true,
        subject: true,
        status: true,
        error: true,
        createdAt: true,
        sentAt: true,
        nextTryAt: true,
      },
    }),
    db.emailLog.count({ where }),
    db.emailLog.count({ where: { status: "FAILED" } }),
  ]);
  return { emails: rows, page, pages: Math.max(1, Math.ceil(total / PAGE)), failed };
});
