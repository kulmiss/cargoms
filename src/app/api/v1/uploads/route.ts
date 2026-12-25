import { route, query, fail, readLimited } from "@/lib/api";
import { can } from "@/lib/auth";
import { saveFile, MAX_UPLOAD, sniffImage } from "@/lib/storage";

// Upload one photo (payment proof, item photo, air waybill, damage photo, or the company logo).
// We look at the file itself to see what it is. We do not trust the name or the type the browser sends.
const FOLDERS: Record<string, string[]> = {
  proof: ["payments.take", "shipments.create", "pickup.do", "trips.drive", "batches.manage", "moneyout.add"],
  items: ["shipments.create", "shipments.edit"],
  branding: ["settings.manage"],
  damage: ["damage.report", "trips.drive"],
};

/** One worker: at most this many photos in one hour. A busy counter needs far fewer. It stops a stolen login from filling the disk. */
const PHOTOS_PER_HOUR = 200;
const g = globalThis as unknown as { __cargomsUploads?: Map<string, { n: number; first: number }> };

function countUpload(userId: string, now = Date.now()) {
  const all = (g.__cargomsUploads ??= new Map());
  for (const [k, v] of all) if (now - v.first > 60 * 60_000) all.delete(k);
  const mine = all.get(userId) ?? { n: 0, first: now };
  if (mine.n >= PHOTOS_PER_HOUR) fail(429, "You added very many photos in the last hour. Please wait and try again.");
  all.set(userId, { ...mine, n: mine.n + 1 });
}

export const POST = route({}, async ({ req, user }) => {
  const folder = query(req).get("folder") ?? "";
  // Only our own folder names (not names like "constructor" that every object has).
  const perms = Object.hasOwn(FOLDERS, folder) ? FOLDERS[folder] : undefined;
  if (!perms) fail(400, "Bad folder.");
  if (!perms!.some((p) => can(user, p))) fail(403, "You are not allowed to do this.");
  countUpload(user.id);
  const sent = await readLimited(req, MAX_UPLOAD + 64 * 1024, "The photo is too big (6 MB max).");
  let file: FormDataEntryValue | null = null;
  try {
    const headers = { "content-type": req.headers.get("content-type") ?? "" };
    file = (await new Response(new Uint8Array(sent), { headers }).formData()).get("file");
  } catch {
    fail(400, "Please send a photo.");
  }
  if (!file || typeof file === "string") fail(400, "Please send a photo.");
  const data = Buffer.from(await (file as File).arrayBuffer());
  if (data.length > MAX_UPLOAD) fail(413, "The photo is too big (6 MB max).");
  // SVG pictures can hold scripts, so only the logo (by the owner) may be SVG.
  const type = sniffImage(data, folder === "branding");
  if (!type)
    fail(
      400,
      folder === "branding"
        ? "Only photos (JPG, PNG, WEBP) or a clean SVG logo are allowed."
        : "Only photos (JPG, PNG, WEBP) are allowed.",
    );
  const url = await saveFile(folder, type!, data);
  return { url };
});
