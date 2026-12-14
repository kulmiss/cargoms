import { db } from "@/lib/db";

// Simple check for hosting services and uptime monitors. No login needed. Shows no private data.
export const dynamic = "force-dynamic";
export async function GET() {
  const t0 = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, dbMs: Date.now() - t0 }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Database is not reachable." }, { status: 503 });
  }
}
