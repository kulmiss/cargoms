# Tax (TIN and VAT)

- **TIN:** the tax number of the company.
- **VAT:** a tax in percent, on top of the price.

| | |
| --- | --- |
| Where | Settings > TIN and VAT |
| Right | `tax.manage`. At the start only the super admin has it |
| API | `GET` and `PUT /settings/tax` |
| Saved in | Setting `tax`, by country. And on each shipment: `tin`, `vatNo`, `vatPercent`, `vat` |

<Picture src="settings-tax.webp" text="One box for each country." />

## The math

```
price of the boxes
− loyalty discount
− discount
= net
+ VAT (net × percent, 2 decimals)
= total
```

```code-of
src/lib/tax.ts # vatPercentOf, addVat
```

The screen and the server use the same function.

## Rules

- It is the country of the **sending** branch, also when the receiver pays.
- `total` has the VAT in it. So payments, refunds and the money check need no special code.
- An item keeps its own numbers. A new percent never changes an old item.
- When somebody fixes the weight of an old item, the percent of the item is used, not the newest one.
- The report "VAT for each month" always counts whole months. Money that was given back is taken away.
- In the Profit report, VAT is not income.

::: warning Ask an accountant
We do not know if a printed receipt is enough by law, or which percent is right. The owner must ask an accountant.
:::
