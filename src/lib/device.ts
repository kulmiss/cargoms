// Turns the long browser text (user agent) into short, easy words, like "Chrome on Android".

export function deviceName(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s.trim()) return "Unknown device";
  const browser = /EdgA?\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser\//.test(s)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(s)
          ? "Firefox"
          : /CriOS\/|Chrome\//.test(s)
            ? "Chrome"
            : /Safari\//.test(s) && /Version\//.test(s)
              ? "Safari"
              : /curl\/|node|undici|okhttp|python/i.test(s)
                ? "Program"
                : "Browser";
  const system = /Android/.test(s)
    ? "Android"
    : /iPhone|iPod/.test(s)
      ? "iPhone"
      : /iPad/.test(s)
        ? "iPad"
        : /Windows/.test(s)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(s)
            ? "Mac"
            : /CrOS/.test(s)
              ? "Chromebook"
              : /Linux/.test(s)
                ? "Linux"
                : "";
  return system ? `${browser} on ${system}` : browser;
}

/** A phone or tablet (not a computer). */
export function isPhone(ua: string | null | undefined): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/.test(ua ?? "");
}

/** "Online now" means the worker did something in the last 5 minutes. */
export const ONLINE_MINUTES = 5;

export function isOnlineNow(lastSeenAt: Date | string, now = Date.now()): boolean {
  return now - new Date(lastSeenAt).getTime() <= ONLINE_MINUTES * 60_000;
}

/**
 * Does this browser use an answer that the page told it to get early (askEarly in load-problem.tsx)?
 * Safari does not: it asks the same address again. Every browser on an iPhone is Safari inside.
 * Only Chrome, Edge and the like have "Chrome/" in their name ("CriOS/" is Chrome on an iPhone).
 */
export const usesEarlyAnswers = (ua: string) => !ua.includes("AppleWebKit") || ua.includes("Chrome/");
