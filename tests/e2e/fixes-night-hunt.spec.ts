// Screen bugs found in the night bug hunt of 25/26 Dec 2026 (see docs/DECISIONS.md).
import { test, expect, type Page } from "./fixtures";
import { loginAs, PASSWORD } from "./helpers";
import { testDb } from "../api/db";
import { PHONES, branch, call, login, mustSave, payType, randomPhone, readyItem } from "../api/helpers";
import { dayKey } from "../../src/lib/dates";

const MANAGER = "0911000010";
const DIRE_COUNTER = "0911000021";
const OWNER = "0911000001";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const field = (p: Page, name: string) => p.locator(`[data-field="${name}"]`);
const popup = (p: Page, title: string) => p.getByRole("dialog", { name: title });

async function makeBatch(driverPhone?: string) {
  const s = await mustSave(await login(PHONES.boleCounter));
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const made = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET9", shipmentIds: [s.id] });
  const b = made.data.batch as { id: string; code: string };
  if (driverPhone) {
    const me = (await call(await login(driverPhone), "GET", "/auth/me")).data.user;
    await call(m, "POST", `/batches/${b.id}/driver`, { side: "OUT", driverId: me.id });
  }
  return b;
}

test("new shipment: another country for the sending branch also changes the way to pay", async ({ browser }) => {
  test.setTimeout(120_000); // the owner logs in two times here, and each code of the app works only once
  const p = await loginAs(browser, OWNER);
  await p.goto("/shipments/new");
  const from = p.getByLabel("Sending branch");
  const bole = await branch("Bole");
  const km4 = await branch("Mogadishu KM4");
  await from.selectOption(bole.id);
  const pay = p.getByLabel("How does the sender pay?");
  const { types } = (await call(await login(PHONES.owner), "GET", "/payment-types")).data as {
    types: { id: string; countryId: string | null; active: boolean }[];
  };
  const local = types.find((t) => t.active && t.countryId === bole.city.country.id)!; // for example Telebirr
  await pay.selectOption(local.id);
  await from.selectOption(km4.id);
  // Fill the rest, and look at what is sent.
  await p.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await field(p, "sender.phone").fill("0612345678");
  await field(p, "sender.name").fill("Night Sender");
  await field(p, "receiver.phone").fill(randomPhone());
  await field(p, "receiver.name").fill("Night Receiver");
  await p.getByRole("checkbox", { name: "Clothes", exact: true }).check();
  await field(p, "boxes.0.weightKg").fill("2");
  const shown = await pay.inputValue();
  const sent = p.waitForRequest((r) => r.url().endsWith("/api/v1/shipments") && r.method() === "POST");
  await p.getByRole("button", { name: "Save shipment" }).first().click();
  expect((await sent).postDataJSON().payment.paymentTypeId).toBe(shown);
  expect(shown).not.toBe(local.id);
});

test("pick up: another person needs a new look at the ID card", async ({ browser }) => {
  const s = await readyItem();
  const p = await loginAs(browser, DIRE_COUNTER);
  await p.goto(`/pickup?code=${s.code}`);
  const id = p.getByRole("checkbox", { name: /I checked the ID card/ });
  await id.check();
  await p.getByRole("button", { name: "The receiver", exact: true }).click(); // the same person: it stays
  await expect(id).toBeChecked();
  await p.getByRole("button", { name: /Someone else/ }).click();
  await expect(id).not.toBeChecked();
  await expect(p.getByText("Name of the person (must match the ID)")).toBeVisible();
});

test("batch: saving the airline cost keeps the waybill number that came in meanwhile", async ({ browser }) => {
  const b = await makeBatch();
  const p = await loginAs(browser, MANAGER);
  await p.goto(`/batches/${b.id}`);
  await p.getByRole("button", { name: "Change the flight details" }).click();
  await expect(field(p, "airlineCost")).toBeVisible();
  await testDb.batch.update({ where: { id: b.id }, data: { awbNumber: "071-99999999" } }); // the driver types it
  await field(p, "airlineCost").fill("1500");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await expect(p.getByText("Saved.", { exact: true })).toBeVisible();
  const now = await testDb.batch.findUniqueOrThrow({ where: { id: b.id } });
  expect(now).toMatchObject({ awbNumber: "071-99999999", costCurrency: "ETB" });
  expect(Number(now.airlineCost)).toBe(1500);
});

test("prices: saving one price does not bring back an old one", async ({ browser }) => {
  const p = await loginAs(browser, OWNER);
  await p.goto("/prices");
  const small = p.getByLabel("Small box, ETB");
  await expect(small).not.toHaveValue("");
  const large = p.getByRole("textbox", { name: /, ETB$/ }).nth(1);
  const old = { small: await small.inputValue(), large: await large.inputValue() };
  // Another manager changes the small box while this page is open.
  const o = await login(PHONES.owner);
  const from = await p.getByLabel("From city").first().inputValue();
  const to = await p.getByLabel("To city").first().inputValue();
  const smallId = (await testDb.category.findFirstOrThrow({ where: { name: "Small box" } })).id;
  const put = (amount: number) =>
    call(o, "PUT", "/prices", {
      fromCityId: from,
      toCityId: to,
      items: [{ categoryId: smallId, currency: "ETB", amount }],
    });
  expect((await put(4321)).status).toBe(200);
  const save = p.getByRole("button", { name: "Save prices" });
  await large.fill("8765");
  await save.click();
  await expect(p.getByText("1 price saved.")).toBeVisible();
  await expect(small).toHaveValue("4321");
  // Put the prices back for the other tests.
  await large.fill(old.large);
  await save.click();
  await expect(large).toHaveValue(old.large);
  expect((await put(Number(old.small))).status).toBe(200);
});

test("my trips: 'change' opens with the waybill number of now", async ({ browser }) => {
  const b = await makeBatch(PHONES.boleDriver);
  await testDb.batch.update({ where: { id: b.id }, data: { awbNumber: "071-11111111" } });
  const p = await loginAs(browser, "0911000060");
  await p.goto("/trips");
  const trip = p.locator("div.card").filter({ hasText: b.code });
  await expect(trip.getByText("071-11111111").first()).toBeVisible();
  await testDb.batch.update({ where: { id: b.id }, data: { awbNumber: "071-22222222" } }); // the branch puts it right
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(trip.getByText("071-22222222").first()).toBeVisible({ timeout: 40_000 });
  await trip.getByRole("button", { name: "change", exact: true }).click();
  await expect(trip.getByLabel("Air waybill number")).toHaveValue("071-22222222");
});

test("shipment: 'Still to pay' names the branch that can take the money", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { to: "Mogadishu KM4" }); // the sender pays, in ETB
  await testDb.payment.deleteMany({ where: { shipmentId: s.id } }); // as if the money was given back
  await testDb.shipment.update({ where: { id: s.id }, data: { paid: false } });
  const p = await loginAs(browser, "0610000011");
  await p.goto(`/shipments?open=${s.id}`);
  await expect(p.getByText(/Still to pay: .*\(at Bole\)/)).toBeVisible();
});

test("change a shipment: a pickup branch that is turned off is still shown", async ({ browser }) => {
  const dire = await branch("Dire Dawa Center");
  const name = `Night Branch ${Date.now() % 100000}`;
  const off = await testDb.branch.create({ data: { name, cityId: dire.cityId, active: false } });
  const s = await mustSave(await login(PHONES.boleCounter));
  await testDb.shipment.update({ where: { id: s.id }, data: { destBranchId: off.id } });
  const p = await loginAs(browser, MANAGER);
  await p.goto(`/shipments?open=${s.id}`);
  await p.getByRole("button", { name: "Change", exact: true }).click();
  await expect(field(p, "destBranchId").locator("option:checked")).toHaveText(`${name} (turned off)`);
});

test("money check: a payment that comes in during Confirm shows at once", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.piassaCounter)); // there is some money today
  const piassa = await branch("Piassa");
  const cash = await payType("Cash");
  const today = dayKey(new Date(), "Africa/Addis_Ababa");
  // Another test may have confirmed this day already. Then the boxes are locked, so open the day again.
  await testDb.moneyCheck.deleteMany({ where: { branchId: piassa.id, dayKey: today } });
  const p = await loginAs(browser, "0911000013");
  await p.goto("/money-check");
  const boxes = p.getByPlaceholder(/Counted cash|Checked amount/);
  await expect(boxes.first()).toBeVisible();
  for (const b of await boxes.all()) await b.fill("1");
  await p.getByRole("button", { name: "Confirm branch total" }).click();
  const who = `Night Worker ${Date.now() % 100000}`;
  await testDb.payment.create({
    data: {
      shipmentId: s.id,
      branchId: piassa.id,
      userId: (await testDb.user.findFirstOrThrow({ where: { phone: PHONES.owner } })).id,
      userName: who,
      amount: 10,
      currency: "ETB",
      paymentTypeId: cash.id,
      dayKey: today,
    },
  });
  await p.getByRole("button", { name: "Yes, confirm" }).click();
  await expect(p.getByText("Please check the money of every worker first.")).toBeVisible();
  await expect(p.getByLabel(`${who}, Cash, ETB`)).toBeVisible();
  await testDb.payment.deleteMany({ where: { userName: who } });
});

test("reports: 'today' is the day of the worker's country, not of the computer", async ({ browser }) => {
  const today = dayKey(new Date(), "Africa/Addis_Ababa");
  // A computer with a wrong time zone, where it is another day now.
  const timezoneId = ["Pacific/Kiritimati", "Pacific/Pago_Pago"].find((z) => dayKey(new Date(), z) !== today)!;
  const p = await loginAs(browser, MANAGER, PASSWORD, { timezoneId });
  const asked = new Set<string | null>();
  p.on("request", (r) => {
    if (r.url().includes("/reports/smart?")) asked.add(new URL(r.url()).searchParams.get("to"));
  });
  await p.goto("/reports");
  await p.waitForLoadState("networkidle");
  expect([...asked]).toEqual([today]);
});

test("activity log: Money out and Supplies can be picked, and Payments shows only payments", async ({ browser }) => {
  const p = await loginAs(browser, OWNER);
  await p.goto("/activity");
  await p.getByRole("button", { name: "Filter" }).click();
  const pick = p.getByLabel("Action", { exact: true });
  await expect(pick.locator("option", { hasText: "Money out" })).toHaveCount(1);
  await expect(pick.locator("option", { hasText: "Supplies" })).toHaveCount(1);
  const asked = p.waitForRequest((r) => r.url().includes("action=payment"));
  await pick.selectOption({ label: "Payments" });
  expect(new URL((await asked).url()).searchParams.get("action")).toBe("payment.");
});

test("damage: a photo that is taken away while another one uploads does not come back", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const p = await loginAs(browser, MANAGER);
  await p.goto(`/shipments?open=${s.id}`);
  await p.getByRole("button", { name: "Report damage" }).click();
  const form = popup(p, `Report damage: ${s.code}`);
  const add = (name: string) =>
    form.getByLabel("Add photo").setInputFiles({ name, mimeType: "image/png", buffer: PNG });
  await add("one.png");
  const photos = form.getByRole("img", { name: /Damage photo/ });
  await expect(photos).toHaveCount(1);
  let go = () => {};
  const wait = new Promise<void>((r) => (go = r));
  await p.route("**/api/v1/uploads*", async (r) => {
    await wait;
    await r.continue();
  });
  const done = p.waitForResponse("**/api/v1/uploads*");
  await add("two.png");
  await form.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(photos).toHaveCount(0);
  go();
  await done;
  await expect(photos).toHaveCount(1);
  await expect(form.getByText("Uploading...")).toHaveCount(0);
  await expect(photos).toHaveCount(1);
});
