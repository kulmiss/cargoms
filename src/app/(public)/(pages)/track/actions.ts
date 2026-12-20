"use server";
import { redirect } from "next/navigation";

// The search box on /track and /t/CODE sends the code here.
export async function goTrack(form: FormData) {
  const code = String(form.get("code") ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (code) redirect(`/t/${encodeURIComponent(code)}`);
}
