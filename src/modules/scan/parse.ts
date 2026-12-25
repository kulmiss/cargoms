/** An item code typed in a search box, like it is saved: "add48213", "add 48213" and "ADD-48213-2" find ADD-48213.
 *  Any other text comes back in big letters. */
export function codeSearch(text: string) {
  const part = /^\s*([A-Za-z]{3})[\s–—_-]{0,3}(\d{1,6})\s*$/.exec(text);
  return parseScan(text)?.code ?? (part ? `${part[1]}-${part[2]}` : text.trim()).toUpperCase();
}

// Read what a scanner gives us. Works with:
//  - our QR stickers: https://site/t/ADD-48213?b=2
//  - typed codes: ADD-48213 or ADD-48213-2 or add48213/2 or add 48213
export function parseScan(raw: string): { code: string; box: number | null } | null {
  const t = raw.trim();
  if (!t) return null;
  let code: string | null = null;
  let box: number | null = null;
  try {
    const u = new URL(t);
    // Case does not matter: a USB scanner with Caps Lock on sends "HTTPS://SITE/T/ADD-48213?B=2".
    const m = u.pathname.match(/\/t\/([A-Za-z]{3}-?\d{5,6})/i);
    if (m) code = m[1];
    const b = u.searchParams.get("b") ?? u.searchParams.get("B");
    if (b && /^\d+$/.test(b)) box = Number(b);
  } catch {
    const m = t.match(/^([A-Za-z]{3})[\s\-–—_]{0,3}(\d{5,6})(?:[\s\-–—/.]{1,3}(\d{1,2}))?$/);
    if (m) {
      code = `${m[1]}-${m[2]}`;
      if (m[3]) box = Number(m[3]);
    }
  }
  if (!code) return null;
  code = code.toUpperCase();
  if (!code.includes("-")) code = `${code.slice(0, 3)}-${code.slice(3)}`;
  return { code, box };
}
