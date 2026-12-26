import { getSettings } from "@/lib/settings";
import { ICON_SIZES, makeIcon } from "@/lib/phone-app";

// The picture of the app on the home screen of a phone. Phones ask for it without a login, like the logo.
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const size = Number((await ctx.params).size);
  if (!ICON_SIZES.includes(size)) return new Response("Not found", { status: 404 });
  const icon = await makeIcon(size, (await getSettings()).branding);
  return new Response(new Uint8Array(icon), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
}
