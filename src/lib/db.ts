import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

// Busy moments (many counters save at the same time): a save waits in line for a free database connection
// and for the rows it needs. Prisma's normal limits (2 seconds to get a connection, 5 seconds for the whole save)
// were too short on a slow computer: some saves failed with "error 500" instead of waiting a moment.
// Now a save may wait up to 10 seconds for a connection and take up to 20 seconds.
export const db =
  g.prisma ?? new PrismaClient({ log: ["error"], transactionOptions: { maxWait: 10_000, timeout: 20_000 } });
if (process.env.NODE_ENV !== "production") g.prisma = db;
