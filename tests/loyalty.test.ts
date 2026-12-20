import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOYALTY,
  levelFor,
  loyaltyDiscount,
  loyaltyProblem,
  nextReward,
  nextRewardAt,
  ordinal,
  rewardsEarned,
  type LoyaltySettings,
} from "../src/lib/loyalty";

const S: LoyaltySettings = { ...DEFAULT_LOYALTY, on: true }; // every 10: Bronze 1 (10%), Silver 50 (15%), Gold 100 (20%)

/** Plays the server rules: save = count +1 and maybe use a reward; cancel = count -1 and give back the reward. */
function customer(s = S) {
  let count = 0,
    used = 0;
  const saved: { no: number; used: boolean }[] = [];
  return {
    save(remove = false) {
      const r = nextReward(s, count, used);
      count++;
      const use = r.ready && !remove;
      if (use) used++;
      const item = { no: r.no, used: use, percent: use ? r.percent : 0, ready: r.ready };
      saved.push(item);
      return item;
    },
    cancel(i: number) {
      const it = saved[i];
      count--;
      if (it.used) used--;
    },
    get count() {
      return count;
    },
    get used() {
      return used;
    },
  };
}

describe("loyalty rules", () => {
  it("every 10th shipment gets the discount of its level, the count never starts again", () => {
    const c = customer();
    const got: number[] = [];
    for (let i = 1; i <= 120; i++) if (c.save().used) got.push(i);
    expect(got).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
    const c2 = customer();
    const pct: Record<number, number> = {};
    for (let i = 1; i <= 120; i++) {
      const r = c2.save();
      if (r.used) pct[i] = r.percent;
    }
    expect(pct[10]).toBe(10);
    expect(pct[40]).toBe(10);
    expect(pct[50]).toBe(15); // the 50th is already Silver
    expect(pct[90]).toBe(15);
    expect(pct[100]).toBe(20);
    expect(pct[120]).toBe(20);
  });

  it("the first 9 shipments get nothing", () => {
    const c = customer();
    for (let i = 1; i <= 9; i++) expect(c.save().used).toBe(false);
  });

  it("a removed discount moves to the next shipment (and only one per shipment)", () => {
    const c = customer();
    for (let i = 1; i <= 9; i++) c.save();
    expect(c.save(true)).toMatchObject({ no: 10, ready: true, used: false });
    expect(c.save()).toMatchObject({ no: 11, used: true, percent: 10 });
    expect(c.save()).toMatchObject({ no: 12, used: false });
    for (let i = 13; i <= 19; i++) c.save();
    expect(c.save()).toMatchObject({ no: 20, used: true });
  });

  it("two removed in a row: the rewards wait, then come one per shipment", () => {
    const c = customer();
    for (let i = 1; i <= 9; i++) c.save();
    c.save(true); // 10
    for (let i = 11; i <= 19; i++) c.save(true); // removed again and again
    expect(c.save()).toMatchObject({ no: 20, used: true }); // reward of 10
    expect(c.save()).toMatchObject({ no: 21, used: true }); // reward of 20
    expect(c.save()).toMatchObject({ no: 22, used: false });
  });

  it("cancelling the 10th (with the discount) gives the reward back: the next one is the 10th again", () => {
    const c = customer();
    for (let i = 1; i <= 10; i++) c.save();
    expect(c.used).toBe(1);
    c.cancel(9);
    expect(c.count).toBe(9);
    expect(c.used).toBe(0);
    expect(c.save()).toMatchObject({ no: 10, used: true });
  });

  it("cancelling an old normal shipment after the reward does not give a second reward", () => {
    const c = customer();
    for (let i = 1; i <= 10; i++) c.save();
    c.cancel(3);
    expect(c.save()).toMatchObject({ no: 10, used: false }); // already got the reward for 10
    for (let i = 11; i <= 19; i++) expect(c.save().used).toBe(false);
    expect(c.save()).toMatchObject({ no: 20, used: true });
  });

  it("cancelling the 10th after the 11th was saved: the next one still gets the reward", () => {
    const c = customer();
    for (let i = 1; i <= 11; i++) c.save();
    c.cancel(9); // the 10th, which had the discount
    expect(c.save()).toMatchObject({ no: 11, used: true });
  });

  it("off = no discount", () => {
    const c = customer({ ...S, on: false });
    for (let i = 1; i <= 30; i++) expect(c.save().used).toBe(false);
  });

  it("no level yet = no discount, and the reward waits for the first level", () => {
    const s: LoyaltySettings = {
      on: true,
      every: 10,
      levels: [{ name: "Gold", from: 15, percent: 20, color: "gold" }],
    };
    const c = customer(s);
    const got: number[] = [];
    for (let i = 1; i <= 30; i++) if (c.save().used) got.push(i);
    expect(got).toEqual([15, 20, 30]);
  });

  it("nextRewardAt always matches what really happens", () => {
    const settings: LoyaltySettings[] = [
      S,
      { on: true, every: 3, levels: [{ name: "A", from: 1, percent: 5, color: "blue" }] },
      {
        on: true,
        every: 7,
        levels: [
          { name: "A", from: 12, percent: 5, color: "blue" },
          { name: "B", from: 30, percent: 50, color: "red" },
        ],
      },
    ];
    for (const s of settings) {
      for (let count = 0; count < 70; count++) {
        for (let used = 0; used <= Math.floor((count + 1) / s.every) + 1; used++) {
          const at = nextRewardAt(s, count, used);
          // Play shipments with no reward used until one is ready.
          let n = count,
            found: { no: number; percent: number } | null = null;
          for (let k = 0; k < 500; k++) {
            const r = nextReward(s, n, used);
            if (r.ready) {
              found = { no: r.no, percent: r.percent };
              break;
            }
            n++;
          }
          expect(at).toEqual(found);
        }
      }
    }
  });

  it("levels, discount money and words", () => {
    expect(levelFor(S.levels, 0)).toBeNull();
    expect(levelFor(S.levels, 49)?.name).toBe("Bronze");
    expect(levelFor(S.levels, 50)?.name).toBe("Silver");
    expect(levelFor(S.levels, 1000)?.name).toBe("Gold");
    expect(rewardsEarned(19, 10)).toBe(1);
    expect(loyaltyDiscount(1234.5, 15)).toBe(185.18); // 185.175 rounds up
    expect(loyaltyDiscount(100, 0)).toBe(0);
    expect(loyaltyDiscount(0, 10)).toBe(0);
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "10th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
      "111th",
    ]);
  });

  it("checks the owner's settings", () => {
    expect(loyaltyProblem(S)).toBeNull();
    expect(loyaltyProblem(DEFAULT_LOYALTY)).toBeNull();
    expect(loyaltyProblem({ ...S, every: 1 })).toMatch(/2 to 1000/);
    expect(loyaltyProblem({ ...S, every: 2.5 })).toMatch(/whole number/);
    expect(loyaltyProblem({ ...S, levels: [] })).toMatch(/at least one level/);
    expect(loyaltyProblem({ ...S, on: false, levels: [] })).toBeNull();
    expect(loyaltyProblem({ ...S, levels: [{ name: "A", from: 1, percent: 51, color: "gold" }] })).toMatch(/50%/);
    expect(loyaltyProblem({ ...S, levels: [{ name: "A", from: 1, percent: 99, color: "gold" }] })).toMatch(/50%/);
    expect(loyaltyProblem({ ...S, levels: [{ name: "A", from: 1, percent: 0, color: "gold" }] })).toMatch(/1%/);
    expect(
      loyaltyProblem({
        ...S,
        levels: [
          { name: "A", from: 1, percent: 10, color: "gold" },
          { name: "a", from: 5, percent: 10, color: "gold" },
        ],
      }),
    ).toMatch(/same name/);
    expect(
      loyaltyProblem({
        ...S,
        levels: [
          { name: "A", from: 5, percent: 10, color: "gold" },
          { name: "B", from: 5, percent: 10, color: "gold" },
        ],
      }),
    ).toMatch(/same shipment/);
    expect(loyaltyProblem({ ...S, levels: [{ name: "A", from: 0, percent: 10, color: "gold" }] })).toMatch(/1 or more/);
    expect(loyaltyProblem({ ...S, levels: [{ name: "A", from: 1, percent: 10, color: "orange" as never }] })).toMatch(
      /color/,
    );
    expect(
      loyaltyProblem({
        ...S,
        levels: Array.from({ length: 11 }, (_, i) => ({
          name: `L${i}`,
          from: i + 1,
          percent: 5,
          color: "gold" as const,
        })),
      }),
    ).toMatch(/10 levels/);
  });
});
