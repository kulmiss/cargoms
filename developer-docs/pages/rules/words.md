# Rules for words

Very easy English everywhere: buttons, labels, errors, messages, help, comments and these docs. Many people who use CargoMS learned English as a second or third language.

## How

- Short sentences. One idea in one sentence.
- Words that everybody knows. "Pick", not "select". "Change", not "modify". "Wrong", not "invalid".
- Say what to **do**: "Please type a phone number with 9 numbers."
- A hard word that must be there gets a short explanation.
- No "etc.", no short forms, no jokes.

| Do not write | Write |
| --- | --- |
| Invalid input | Please type a clear number, like 1000 or 12.5. |
| Operation successful | Saved. |
| Unauthorized | You are not allowed to do this. |
| Are you sure? | Cancel this shipment? The sender gets the money back. |
| Error 500 | Something went wrong. Please try again. |
| 1 box(es) | 1 box, 2 boxes (`many()` in `src/lib/plural.ts`) |

## The same word for the same thing

| We say | We do not say |
| --- | --- |
| Shipment, item | Parcel, consignment, order |
| Box | Piece, package |
| Batch, flight batch | Manifest, load |
| Branch | Office, station |
| Worker | User, employee, agent |
| Sender, receiver | Shipper, consignee |
| Pick up | Delivery, collection |
| Code | Tracking number, reference |
| Turned off | Disabled |

More words: [Words we use](/start/words).

## Two strict rules

1. **Never write "the owner" on a screen for workers.** Write "your manager" or "the main office". Only the owner and the super admin see the word "owner".
2. **Never write the company name in the code.** It comes from Settings. Use `companyName()` from `src/lib/company.ts`.

## Messages to customers

- 160 letters at most. Longer costs more money.
- The company name first. Then the code. Then what to do.
- Never the name or phone number of another person.

## When you change a word

Search for the old word in `src/modules/help`, in `tests`, and in `developer-docs/pages`. Help that names a button that is not there is worse than no help.
