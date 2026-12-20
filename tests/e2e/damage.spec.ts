// Damage reports in a real browser: the counter reports a damaged box with a photo,
// the owner decides on the Damage page, and the pick up page warns the worker.
import { test, expect, type Page } from "@playwright/test";
import { loginAs } from "./helpers";
import { branch, call, login, mustSave, readyItem, PHONES } from "../api/helpers";
import type { DamageReport } from "../api/types";

// A tiny real PNG (1x1 pixel)
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const popup = (p: Page, title: string | RegExp) =>
  p.locator("div.card").filter({ has: p.getByRole("heading", { name: title }) });

test.beforeAll(async () => {
  await call(await login(PHONES.superAdmin), "POST", "/features", { key: "damage", enabled: true, confirm: true });
});

test("counter reports damage with a photo, owner decides to pay the customer", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 2 });
  const counter = await loginAs(browser, "0911000011");
  await counter.goto(`/shipments?open=${s.id}`);
  await counter.getByRole("button", { name: "Report damage" }).click();
  const form = popup(counter, `Report damage: ${s.code}`);
  // Nothing filled: clear messages, nothing is sent.
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(counter.getByText("Please choose the damaged box.")).toBeVisible();
  await form.getByRole("checkbox", { name: new RegExp(`${s.code}-2`) }).check();
  await form.getByRole("textbox", { name: "What is damaged?" }).fill("Box is wet and open");
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(counter.getByText("Please add at least 1 photo.")).toBeVisible();
  await form.getByLabel("Add photo").setInputFiles({ name: "wet.png", mimeType: "image/png", buffer: PNG });
  await expect(form.getByRole("img", { name: "Damage photo 1" })).toBeVisible();
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(counter.getByText("Damage reported. It will be checked.")).toBeVisible();
  await expect(counter.getByText("This item has a damage report.")).toBeVisible();
  await expect(counter.getByText("Box is wet and open")).toBeVisible();
  await expect(counter.getByText("Waiting for an answer")).toBeVisible();

  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/damage");
  await owner.getByPlaceholder(/Code, name, phone/).fill(s.code);
  const row = owner.getByRole("row").filter({ hasText: s.code });
  await expect(row).toContainText("Box is wet and open");
  await row.getByRole("button", { name: "Decide" }).click();
  const decide = popup(owner, `Damage: ${s.code}`);
  await decide.getByRole("button", { name: "Save answer" }).click();
  await expect(owner.getByText("Please choose what to do.")).toBeVisible();
  await decide.getByRole("radio", { name: "Pay the customer" }).click();
  await decide.getByRole("spinbutton", { name: /How much money/ }).fill("300");
  await decide.getByRole("button", { name: "Save answer" }).click();
  await expect(owner.getByText("Answer saved. The branch was told.")).toBeVisible();
  await owner.getByRole("button", { name: "All", exact: true }).click();
  await expect(owner.getByRole("row").filter({ hasText: s.code })).toContainText("Pay the customer 300 ETB");

  // The counter sees the answer on the shipment.
  await counter.reload();
  await expect(counter.getByText("Pay the customer 300 ETB")).toBeVisible();
});

test("pick up page warns about damage and can report it", async ({ browser }) => {
  const s = await readyItem();
  const w = await loginAs(browser, "0911000021");
  await w.goto(`/pickup?code=${s.code}`);
  await w.getByText(s.code).first().click();
  await expect(w.getByText(/This item has a damage report/)).toHaveCount(0);
  await w.getByRole("button", { name: /Report damage/ }).click();
  const form = popup(w, `Report damage: ${s.code}`);
  // One box: it is ticked already.
  await expect(form.getByRole("checkbox")).toBeChecked();
  await form.getByRole("textbox", { name: "What is damaged?" }).fill("Receiver says the glass is broken");
  await form.getByLabel("Add photo").setInputFiles({ name: "glass.png", mimeType: "image/png", buffer: PNG });
  await expect(form.getByRole("img", { name: "Damage photo 1" })).toBeVisible();
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(w.getByText(/This item has a damage report \(1\)/)).toBeVisible();
  // The item can still be given out.
  await w.getByRole("checkbox", { name: /I checked the ID card/ }).check();
  await expect(w.getByRole("button", { name: "Done — give the item" })).toBeEnabled();
});

test("a driver has no Damage menu and cannot open the page", async ({ browser }) => {
  const d = await loginAs(browser, "0911000060");
  await expect(d.getByRole("link", { name: "Damage" })).toHaveCount(0);
  await d.goto("/damage");
  await expect(d.getByText("You are not allowed to open this page.")).toBeVisible();
});

test("a driver reports damage from My trips and from Scan, without opening the shipment", async ({ browser }) => {
  const m = await login(PHONES.boleManager);
  const dr = await login(PHONES.boleDriver);
  const me = (await call(dr, "GET", "/auth/me")).data.user;
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 2 });
  const b = await call(m, "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET302",
    shipmentIds: [s.id],
  });
  await call(m, "POST", `/batches/${b.data.batch.id}/driver`, { side: "OUT", driverId: me.id });

  const d = await loginAs(browser, "0911000060");
  await d.goto("/trips");
  const trip = d.locator("div.card").filter({ hasText: b.data.batch.code });
  await trip.getByRole("button", { name: /Report damage/ }).click();
  const pick = popup(d, "Report damage");
  await pick.getByRole("combobox", { name: /Which item/ }).selectOption(s.code);
  await pick.getByRole("button", { name: "Next" }).click();
  const form = popup(d, `Report damage: ${s.code}`);
  await form.getByRole("checkbox", { name: `${s.code}-1` }).check();
  await form.getByRole("textbox", { name: "What is damaged?" }).fill("Box fell from the truck");
  await form.getByLabel("Add photo").setInputFiles({ name: "fell.png", mimeType: "image/png", buffer: PNG });
  await expect(form.getByRole("img", { name: "Damage photo 1" })).toBeVisible();
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(d.getByText("Damage reported. It will be checked.")).toBeVisible();

  // Scan: give box 2 to the airline, then report it from the scan result.
  await d.goto("/scan?step=AIRPORT_OUT");
  await d.getByRole("textbox", { name: "Code" }).fill(`${s.code}-2`);
  await d.getByRole("button", { name: "OK", exact: true }).click();
  await d.getByRole("button", { name: /Report damage on this box/ }).click();
  const form2 = popup(d, `Report damage: ${s.code}`);
  await expect(form2.getByRole("checkbox", { name: `${s.code}-2` })).toBeChecked(); // the scanned box is picked
  await form2.getByRole("textbox", { name: "What is damaged?" }).fill("Torn at the airport");
  await form2.getByLabel("Add photo").setInputFiles({ name: "torn.png", mimeType: "image/png", buffer: PNG });
  await expect(form2.getByRole("img", { name: "Damage photo 1" })).toBeVisible();
  await form2.getByRole("button", { name: "Send report" }).click();
  await expect(d.getByText("Damage reported. It will be checked.")).toBeVisible();

  const list = (await call(await login(PHONES.owner), "GET", `/damage?q=${s.code}`)).data.reports;
  expect(list.map((r: DamageReport) => r.boxNumbers[0]).sort()).toEqual([1, 2]);
});
