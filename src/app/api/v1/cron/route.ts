import { runDue } from "@/modules/jobs";

// For hosting without long-running servers (for example Vercel Cron).
// Call with header: Authorization: Bearer <CRON_SECRET>. Add ?force=1 to run every job now (used by tests).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Not allowed", { status: 401 });
  return Response.json(await runDue(new URL(req.url).searchParams.get("force") === "1"));
}
