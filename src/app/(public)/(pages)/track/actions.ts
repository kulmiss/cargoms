"use server";
import { parseScan } from "@/modules/scan/parse";
import { redirect } from "next/navigation";

// The search box on /track and /t/CODE sends the code here.
export async function goTrack(form: FormData) {
  const text = String(form.get("code") ?? "").trim();
  // The box code on a sticker (ADD-48213-2) also works, and a pasted link.
  const item = parseScan(text);
  const code = item ? item.code + (item.box ? `-${item.box}` : "") : text.toUpperCase().replace(/\s+/g, "");
  if (code) redirect(`/t/${encodeURIComponent(code)}`);
}
