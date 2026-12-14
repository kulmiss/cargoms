import { runDue } from "@/modules/jobs";

// For hosting without long-running servers (for example Vercel Cron).
// Call with header: Authorization: Bearer <CRON_SECRET>
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  return Response.json(await runDue());
}
