import { describe, expect, it } from "vitest";
import { deviceName, isOnlineNow, isPhone } from "@/lib/device";
import { ago } from "@/lib/ago";

describe("device names in easy words", () => {
  it.each([
    [
      "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Chrome on Android",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      "Safari on iPhone",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Edge on Windows",
    ],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Windows"],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
      "Safari on Mac",
    ],
    [
      "Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
      "Samsung Internet on Android",
    ],
    ["", "Unknown device"],
  ])("%s", (ua, name) => expect(deviceName(ua)).toBe(name));

  it("knows phones from computers", () => {
    expect(isPhone("Mozilla/5.0 (Linux; Android 14) Mobile")).toBe(true);
    expect(isPhone("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
  });
});

describe("online now and 'ago' words", () => {
  const now = Date.parse("2026-12-17T12:00:00Z");
  it("online now = used in the last 5 minutes", () => {
    expect(isOnlineNow(new Date(now - 4 * 60_000), now)).toBe(true);
    expect(isOnlineNow(new Date(now - 6 * 60_000), now)).toBe(false);
  });
  it("says how long ago in easy words", () => {
    expect(ago(new Date(now - 20_000), now)).toBe("Just now");
    expect(ago(new Date(now - 3 * 60_000), now)).toBe("3 min ago");
    expect(ago(new Date(now - 60 * 60_000), now)).toBe("1 hour ago");
    expect(ago(new Date(now - 5 * 3600_000), now)).toBe("5 hours ago");
    expect(ago(new Date(now - 2 * 86400_000), now)).toBe("2 days ago");
  });
});
