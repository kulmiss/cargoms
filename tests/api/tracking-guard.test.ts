// The guessing guard on the public tracking page (/t/CODE), bug hunt 20 Dec 2026 (round 28).
// Each test failed BEFORE its fix.
import { describe, it, expect } from "vitest";
import { createHash, createHmac } from "crypto";
import { BASE } from "./helpers";
import { testDb } from "./db";

const get = (ip: string, code: string, extra = "") =>
  fetch(`${BASE}/t/${code}${extra}`, { headers: { "x-forwarded-for": ip } }).then((r) => r.text());
const ipNo = () => `10.28.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;

describe("R28-3 the wrong-code count is kept in the database", () => {
  it("5 wrong codes are saved, so an app restart does not set them back to 0", async () => {
    const ip = ipNo();
    for (let i = 0; i < 5; i++) await get(ip, `ZZZ-2800${i}`);
    const row = await testDb.guessCount.findUnique({ where: { key: `track:${ip}` } });
    expect(row?.n).toBe(5);
    expect(await get(ip, "ZZZ-28010")).toMatch(/Please answer this first/);
  });
});

describe("R28-4 a robot that answers every sum still has to stop", () => {
  it("after 30 wrong codes in one hour the address waits, even with right answers", async () => {
    const ip = ipNo();
    // As if this address already typed 29 wrong codes this hour (the sums were answered right each time).
    await testDb.guessCount.create({ data: { key: `trackhour:${ip}`, n: 29 } });
    expect(await get(ip, "ZZZ-28100")).toMatch(/can not find this code/); // number 30
    const html = await get(ip, "ZZZ-28101");
    expect(html).not.toMatch(/can not find this code/);
    expect(html).toMatch(/Please wait 15 minutes/);
  });
});

describe("R28-5 nobody can make their own answer to the sum", () => {
  it("a token signed with the old key (made from the normal database address) does not work", async () => {
    const ip = ipNo();
    for (let i = 0; i < 5; i++) await get(ip, `ZZZ-2820${i}`);
    // The old key came from DATABASE_URL, which is the same on every normal setup.
    const exp = Date.now() + 5 * 60_000;
    const forge = (url: string) => {
      const key = createHash("sha256")
        .update("cms-captcha:" + url)
        .digest("hex");
      return `${exp}.${createHmac("sha256", key).update(`4|${exp}`).digest("hex").slice(0, 32)}`;
    };
    for (const url of [
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test",
      "postgresql://postgres:postgres@localhost:5432/cargoms_test",
      "postgresql://postgres:postgres@db:5432/cargoms",
    ]) {
      const html = await get(ip, "ZZZ-28210", `?ct=${encodeURIComponent(forge(url))}&ca=4`);
      expect(html).not.toMatch(/can not find this code/);
    }
  });
});
