import { cleanFileName, readLocalFile, typeOf } from "@/lib/storage";
import { getCurrentUser } from "@/lib/auth";

// Photos. Branding pictures are public; payment and item photos need login.
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  // Check the name FIRST, then decide by its folder. ("branding/../proof/x" used to pass as "branding".)
  const name = cleanFileName(path.join("/"));
  if (!name) return new Response("Not found", { status: 404 });
  if (!name.startsWith("branding/") && !(await getCurrentUser()))
    return new Response("Please log in.", { status: 401 });
  try {
    const data = await readLocalFile(name);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": typeOf(name),
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
