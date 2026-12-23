import { createHash, timingSafeEqual } from "crypto";
import { runDue } from "@/modules/jobs";

// For hosting without long-running servers (for example Vercel Cron).
// Call with header: Authorization: Bearer <CRON_SECRET>. Add ?force=1 to run every job now (used by tests).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  // Compared in a way that takes the same time for a right and a wrong key (so the time tells nothing).
  const a = createHash("sha256")
    .update(req.headers.get("authorization") ?? "")
    .digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  if (!secret || !timingSafeEqual(a, b)) return new Response("Not allowed", { status: 401 });
  return Response.json(await runDue(new URL(req.url).searchParams.get("force") === "1"));
}
