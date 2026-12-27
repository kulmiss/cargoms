# Damage

A worker or a driver sees a broken box and reports it with photos. The owner decides what to do.

| | |
| --- | --- |
| Page | `/damage` |
| Rights | `damage.report`, `damage.decide`. Drivers can report boxes of their own trips |
| Switch | `damage` |
| API | `GET` and `POST /damage`, `POST /damage/:id`, `GET /damage/item` |
| Table | `DamageReport` |

<Picture src="damage.webp" text="Two reports wait for an answer." />

```mermaid
flowchart LR
  A["Report:<br/>which boxes,<br/>what is wrong,<br/>1 to 4 photos"] --> B["Alert for<br/>the owner"]
  B --> C{"Answer"}
  C --> D["Pay the customer"]
  C --> E["Fix it"]
  C --> F["No action"]
```

## Rules

- Any time before pick up.
- **The item does not stop.** It goes on normally.
- **Pay the customer only writes down an amount.** It is not a payment. It does not change the money check.
- Customers get no message about it.
- Only one answer counts.
- Who may report on which item: `mayReportDamage` in `src/modules/damage/service.ts`.

[Lost boxes](/features/lost-boxes) show on the same page, with the word "Lost". They use the same table with `lost: true`.

## Files

`src/modules/damage/service.ts` (rules), `src/modules/damage/ui.tsx` (windows and lists, also used by drivers and in the panel of a shipment).
