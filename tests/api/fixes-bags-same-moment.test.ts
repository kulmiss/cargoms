// Bug fixes from round 27 (18 Dec 2026): two shipments use the same bags at the same moment.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number.
import { describe, it, expect, beforeAll } from "vitest";
import { randomInt } from "crypto";
import { call, login, PHONES, saveItem } from "./helpers";

let owner: string, sa: string;
beforeAll(async () => {
  [owner, sa] = await Promise.all([login(PHONES.owner), login(PHONES.superAdmin)]);
  await call(sa, "POST", "/features", { key: "supplies", enabled: true, confirm: true });
});

describe("R27-1 two shipments use the same 2 bags at the same moment, in the other order", () => {
  it("both are saved (no database deadlock, no error 500)", async () => {
    const mk = async () =>
      (
        await call(owner, "POST", "/supplies/items", {
          name: `Deadlock bag ${randomInt(1e9)}`,
          unit: "piece",
          lowAt: 0,
        })
      ).data.item.id as string;
    const [a, b] = [await mk(), await mk()];
    // Many counter workers of one branch save at the same time: half pick bag A then B, half B then A.
    const c = await login(PHONES.boleCounter),
      m = await login(PHONES.boleManager);
    const res = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        saveItem(i % 2 ? c : m, {
          extra: {
            supplies:
              i % 2
                ? [
                    { itemId: a, qty: 1 },
                    { itemId: b, qty: 1 },
                  ]
                : [
                    { itemId: b, qty: 1 },
                    { itemId: a, qty: 1 },
                  ],
          },
        }),
      ),
    );
    expect(res.map((r) => r.status)).toEqual(res.map(() => 200));
  });
});
