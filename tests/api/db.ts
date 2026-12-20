// Direct access to the TEST database, only to set up states that take a long time in real life
// (for example "this account was locked 20 minutes ago").
import { PrismaClient } from "@prisma/client";

export const testDb = new PrismaClient({
  datasourceUrl: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test",
});
