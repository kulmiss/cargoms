# Work out a price

Files: `src/lib/money.ts`, `src/modules/shipments/service.ts`, `src/lib/tax.ts`.

## One box

```code-of
src/lib/money.ts # boxPrice, round2
```

- `ITEM` and `FIXED`: the price is the amount.
- `KG`: amount × weight. Without a weight there is no price.
- `null` means "we do not know the price". It is **not** 0. The caller must stop.

Why does `round2` add a tiny number? A computer cannot keep 83.325 exactly. It keeps 83.32499999. Without the tiny number it would round down.

## All boxes

`priceShipment` is used for a new shipment and for a price fix.

```code-of
src/modules/shipments/service.ts # priceShipment
```

Step by step:

1. **The right money type.** The sender pays in the money of the sending country. The receiver pays in the money of the pickup country.
2. **Read** the prices of this route, the categories and the settings, all at once.
3. **For each box:** is the category in use? Is there a price for it in this money type? Does it need a weight? If something is wrong, `fail` names the box, like `boxes.1.weightKg`. The screen makes this box red.
4. **Warnings** for a heavy box or a forbidden word. They do not stop.
5. **Add up** to the subtotal.

## From subtotal to total

```mermaid
flowchart LR
  A["Subtotal<br/>1,000"] --> B["− loyalty 10%<br/>900"]
  B --> C["− discount 50<br/>850"]
  C --> D["+ VAT 15%<br/>977.50"]
```

(The numbers are an example.) The order is important: the loyalty percent is from the full price, and the VAT is from what is left.

```code-of
src/lib/tax.ts # addVat
```

## Tests

`tests/rules.test.ts`, `tests/tax.test.ts`, `tests/loyalty.test.ts` test the math without a database. When you change a rule here, change these tests first.
