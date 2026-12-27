// After "New shipment", the cursor goes to the sender phone. It must never jump away from a box
// the worker is already typing in (fast typing went into the wrong box before).
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";

test("typing at once after New shipment: every box keeps its own text", async ({ browser }) => {
  const m = await loginAs(browser, "0911000010");
  await m.goto("/shipments/new");
  await m.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await m
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  for (let i = 0; i < 4; i++) {
    const s = uniquePhone("0912"),
      r = uniquePhone("0913");
    // Receiver first: the cursor starts in the sender phone, so this is where a jump would hurt.
    await m
      .getByRole("textbox", { name: /^Phone/ })
      .nth(1)
      .fill(r);
    await m.getByRole("textbox", { name: "Full name" }).nth(1).fill("Fast Receiver");
    await m.getByRole("checkbox", { name: "Other", exact: true }).check();
    await m.getByPlaceholder(/More details/).fill("Books");
    await m
      .getByRole("textbox", { name: /^Phone/ })
      .nth(0)
      .fill(s);
    await m.getByRole("textbox", { name: "Full name" }).nth(0).fill("Fast Sender");
    await expect(m.getByRole("textbox", { name: /^Phone/ }).nth(0)).toHaveValue(s);
    await expect(m.getByRole("textbox", { name: /^Phone/ }).nth(1)).toHaveValue(r);
    await expect(m.getByPlaceholder(/More details/)).toHaveValue("Books");
    await m.getByRole("button", { name: "Save shipment" }).click();
    await expect(m.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
    await m.getByRole("button", { name: /New shipment/ }).click();
  }
});
