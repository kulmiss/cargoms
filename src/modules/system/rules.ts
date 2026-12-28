import { z } from "zod";

/**
 * The password of the zip file. Long, because someone who has the file can try passwords for ever.
 * Only letters that every keyboard and every zip program knows.
 */
export const zipPassword = z
  .string()
  .min(12, "The password for the file must have at least 12 letters or numbers.")
  .max(100, "The password is too long (100 letters max).")
  .regex(/^[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?$/, "Use only English letters, numbers and signs like - or !");

/** "bytes=100-" from a browser that goes on with a download. null = the whole file. */
export function byteRange(header: string | null, size: number): { start: number; end: number } | "bad" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start > end || start >= size ? "bad" : { start, end };
}

/** "3.2 MB". */
export function sizeText(bytes: number) {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}
