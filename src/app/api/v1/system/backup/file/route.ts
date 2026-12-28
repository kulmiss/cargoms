import { createReadStream } from "fs";
import { Readable } from "stream";
import { query, route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { byteRange } from "@/modules/system/rules";
import { fileForTicket, notOnDemo } from "@/modules/system/service";

// The download itself. A download that was cut off can go on where it stopped ("Range"): the file can be very big.
export const GET = route({ perm: ONLY_SUPER_ADMIN }, async ({ req, user }) => {
  notOnDemo();
  const f = await fileForTicket(user, query(req).get("ticket") ?? "");
  const part = byteRange(req.headers.get("range"), f.bytes);
  const headers: Record<string, string> = {
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="${f.name}"`,
    "Cache-Control": "no-store",
    "Accept-Ranges": "bytes",
    ETag: `"${f.name}-${f.bytes}"`,
  };
  if (part === "bad") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${f.bytes}` } });
  const { start, end } = part ?? { start: 0, end: f.bytes - 1 };
  headers["Content-Length"] = String(end - start + 1);
  if (part) headers["Content-Range"] = `bytes ${start}-${end}/${f.bytes}`;
  const file = Readable.toWeb(createReadStream(f.path, { start, end })) as ReadableStream;
  return new Response(file, { status: part ? 206 : 200, headers });
});
