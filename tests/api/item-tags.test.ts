// Item tags: the super admin makes the list, the counter picks some for each box, the receipt shows it (27 Dec 2026).
import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { BASE, PHONES, call, login, mustSave, saveItem, shipment, tag } from "./helpers";
import { testDb } from "./db";

let sa: string, counter: string;
beforeAll(async () => {
  sa = await login(PHONES.superAdmin);
  counter = await login(PHONES.boleCounter);
});
const allOn = () => testDb.itemTag.updateMany({ data: { active: true } });
afterAll(async () => {
  await testDb.itemTag.deleteMany({ where: { name: { startsWith: "Test " } } });
  await allOn();
});

const receipt = async (id: string) =>
  (await (await fetch(`${BASE}/print/${id}?doc=receipt`, { headers: { cookie: `cms_session=${counter}` } })).text())
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
const change = (id: string, box: Record<string, unknown>) =>
  call(counter, "PATCH", `/shipments/${id}`, { boxes: [{ declaredValue: 100, ...box }] });

describe("the list", () => {
  it("only the super admin can change it", async () => {
    const id = (await tag("Shoes")).id;
    for (const p of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const t = await login(p);
      expect((await call(t, "POST", "/item-tags", { name: "Test no" })).status).toBe(403);
      expect((await call(t, "PATCH", `/item-tags/${id}`, { active: false })).status).toBe(403);
    }
    expect((await call(sa, "GET", "/item-tags")).data.tags.at(-1).name).toBe("Other");
  });

  it("add, change the name, no two with the same name", async () => {
    const r = await call(sa, "POST", "/item-tags", { name: "Test Toys" });
    expect(r.status).toBe(200);
    expect((await call(sa, "POST", "/item-tags", { name: "test toys" })).data.error).toBe("This tag already exists.");
    expect((await call(sa, "PATCH", `/item-tags/${r.data.tag.id}`, { name: "Shoes" })).status).toBe(400);
    expect((await call(sa, "PATCH", "/item-tags/nope", { name: "Test x" })).status).toBe(404);

    // The counter can pick it. A new name later does not change the item that is saved already.
    const s = await mustSave(counter, { box: { tagIds: [r.data.tag.id], description: "" } });
    expect((await call(sa, "PATCH", `/item-tags/${r.data.tag.id}`, { name: "Test Games" })).status).toBe(200);
    expect(await receipt(s.id)).toContain("Item 1 - Test Toys");
  });
});

describe("a new shipment", () => {
  it("each box needs a tag that is in use; the extra text is not needed", async () => {
    const none = await saveItem(counter, { box: { tagIds: [] } });
    expect(none).toMatchObject({ status: 400, data: { error: "Box 1: please pick what is inside." } });
    const shoes = await tag("Shoes");
    await call(sa, "PATCH", `/item-tags/${shoes.id}`, { active: false });
    expect((await saveItem(counter, { box: { tagIds: [shoes.id] } })).status).toBe(400);
    await allOn();
    expect((await saveItem(counter, { box: { tagIds: [shoes.id], description: "" } })).status).toBe(200);
  });

  it("many tags for one box: all are on the receipt, in the order of the list; 10 at most", async () => {
    const ids = await Promise.all(["Shoes", "Clothes", "Food"].map(async (n) => (await tag(n)).id));
    const s = await mustSave(counter, { box: { tagIds: [...ids, ids[0]], description: "Two bags" } });
    expect((await shipment(s.id)).boxes[0].tagNames).toEqual(["Clothes", "Food", "Shoes"]);
    expect(await receipt(s.id)).toContain("Item 1 - Clothes, Food, Shoes");
    const many = await saveItem(counter, { box: { tagIds: Array.from({ length: 11 }, (_, i) => `x${i}`) } });
    expect(many.data.error).toBe("What is inside: 10 tags at most for one box.");
  });

  it("all tags turned off: the worker writes what is inside", async () => {
    await testDb.itemTag.updateMany({ data: { active: false } });
    try {
      const empty = await saveItem(counter, { box: { tagIds: [], description: "" } });
      expect(empty.data.error).toBe("Box 1: please write what is inside.");
      const s = await mustSave(counter, { box: { tagIds: [], description: "Old clothes" } });
      const text = await receipt(s.id);
      expect(text).toContain("Item 1");
      expect(text).not.toContain("Item 1 -");
      expect(text).not.toContain("Old clothes");
    } finally {
      await allOn();
    }
  });
});

describe("change a shipment", () => {
  it("other tags; not sent = they stay; not all can be taken away", async () => {
    const s = await mustSave(counter);
    const id = (await shipment(s.id)).boxes[0].id;
    expect((await change(s.id, { id, tagIds: [(await tag("Food")).id], description: "" })).status).toBe(200);
    expect((await shipment(s.id)).boxes[0]).toMatchObject({ tagNames: ["Food"], description: "" });
    expect((await change(s.id, { id, description: "Honey" })).status).toBe(200);
    expect((await shipment(s.id)).boxes[0]).toMatchObject({ tagNames: ["Food"], description: "Honey" });
    expect((await change(s.id, { id, tagIds: [], description: "Honey" })).status).toBe(400);
  });

  it("an old box without tags, or with one that is off now, can still be changed", async () => {
    const s = await mustSave(counter);
    const id = (await shipment(s.id)).boxes[0].id;
    const food = await tag("Food");
    await testDb.box.update({ where: { id }, data: { tagIds: [], tagNames: [] } });
    expect((await change(s.id, { id, tagIds: [], description: "Honey jar" })).status).toBe(200);
    expect((await change(s.id, { id, tagIds: [], description: "" })).status).toBe(400);
    expect((await change(s.id, { id, tagIds: [food.id], description: "" })).status).toBe(200);
    await call(sa, "PATCH", `/item-tags/${food.id}`, { active: false });
    try {
      expect((await change(s.id, { id, tagIds: [food.id], description: "Two jars" })).status).toBe(200);
      expect((await shipment(s.id)).boxes[0]).toMatchObject({ tagNames: ["Food"], description: "Two jars" });
    } finally {
      await allOn();
    }
  });
});
