// Branch supplies in a real browser: owner gives bags, the manager says "we got them",
// the counter uses bags in a shipment and the count goes down.
import { test, expect, type Page } from "@playwright/test";
import { loginAs, uniquePhone } from "./helpers";
import { call, login, PHONES } from "../api/helpers";

/** The pop-up window with this title. */
const popup = (p: Page, title: string | RegExp) => p.locator("div.card").filter({ has: p.getByRole("heading", { name: title }) });

test("owner gives bags, manager gets them, counter uses them in a shipment", async ({ browser }) => {
  const name = `Big bag ${Date.now()}`;
  // Owner: add the supply and give 50 to Bole
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/supplies");
  await owner.getByRole("button", { name: "Supply list" }).click();
  await owner.getByRole("button", { name: "Add supply" }).first().click();
  const add = popup(owner, "Add supply");
  await add.getByRole("textbox", { name: "Name" }).fill(name);
  await add.getByRole("textbox", { name: /Alert when/ }).fill("5");
  await add.getByRole("button", { name: "Save" }).click();
  await owner.getByPlaceholder("Supply name").fill(name);
  await expect(owner.getByRole("table").getByText(name)).toBeVisible();
  await owner.getByRole("button", { name: "Give supplies to a branch" }).click();
  const give = popup(owner, "Give supplies to a branch");
  await give.getByRole("combobox", { name: "To branch" }).selectOption({ label: "Bole" });
  await give.getByRole("combobox", { name: "Supply" }).selectOption({ label: `${name} (piece)` });
  await give.getByRole("textbox", { name: "How many" }).fill("50");
  await give.getByRole("button", { name: "Send", exact: true }).click();
  await expect(owner.getByText(/will press "We got them"/)).toBeVisible();

  // Manager: we got them
  const manager = await loginAs(browser, "0911000010");
  await manager.goto("/supplies");
  await manager.getByRole("button", { name: "Sent by the owner" }).click();
  const row = manager.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: "We got them" }).click();
  await popup(manager, "We got the supplies").getByRole("button", { name: "Save" }).click();
  await expect(manager.getByText("Saved. Your counts went up.")).toBeVisible();
  await manager.getByRole("button", { name: "How many we have" }).click();
  await manager.getByPlaceholder("Supply name").fill(name);
  await expect(manager.getByRole("row").filter({ hasText: name })).toContainText("50");

  // Counter: the shipment form has "Bags and supplies used"
  const counter = await loginAs(browser, "0911000011");
  await counter.goto("/shipments/new");
  await counter.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await counter.getByRole("combobox", { name: "Pickup branch" }).selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = counter.getByRole("textbox", { name: /^Phone/ });
  const names = counter.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(uniquePhone("0912"));
  await names.nth(0).fill("Bag Sender");
  await phones.nth(1).fill(uniquePhone("0913"));
  await names.nth(1).fill("Bag Receiver");
  await counter.getByPlaceholder(/What is inside/).fill("Clothes");
  await expect(counter.getByText("Bags and supplies used")).toBeVisible();
  // The form fills in the bags this worker used last time. Take them off, then add ours.
  const part = counter.locator("section").filter({ hasText: "Bags and supplies used" });
  while (await part.getByRole("button", { name: "Remove" }).count()) await part.getByRole("button", { name: "Remove" }).first().click();
  await part.getByRole("button", { name: "Add", exact: true }).click();
  await part.getByRole("combobox", { name: "What" }).selectOption({ label: name });
  await part.getByRole("textbox", { name: "How many" }).fill("2");
  await counter.getByRole("button", { name: "Save shipment" }).click();
  await expect(counter.getByRole("heading", { name: "Shipment saved" })).toBeVisible();

  const m = await login(PHONES.boleManager);
  const data = (await call(m, "GET", "/supplies")).data;
  const item = data.items.find((i: any) => i.name === name);
  expect(data.branches[0].counts[item.id]).toBe(48);
});
