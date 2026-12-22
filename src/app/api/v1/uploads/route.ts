import { route, query, fail } from "@/lib/api";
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

export const POST = route({}, async ({ req, user }) => {
  const folder = query(req).get("folder") ?? "";
  // Only our own folder names (not names like "constructor" that every object has).
  const perms = Object.hasOwn(FOLDERS, folder) ? FOLDERS[folder] : undefined;
  if (!perms) fail(400, "Bad folder.");
  if (!perms!.some((p) => can(user, p))) fail(403, "You are not allowed to do this.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 64 * 1024)
    fail(413, "The photo is too big (6 MB max).");
  let file: FormDataEntryValue | null = null;
  try {
    file = (await req.formData()).get("file");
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
