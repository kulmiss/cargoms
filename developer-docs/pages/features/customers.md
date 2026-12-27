# Customers

Customers are saved by themselves when an item is saved. One phone number is one customer.

| | |
| --- | --- |
| Page | `/customers` |
| Rights | `customers.view`, `customers.edit` |
| Switch | `customers` |
| API | `GET /customers`, `PATCH /customers/:id`, `GET /customers/lookup` |
| Table | `Customer` |

<Picture src="customers.webp" text="The list of customers, with how many items each one sent and got." />

## Rules

- **The phone is the key.** The same phone with a new name changes the name of the customer. Old items keep the old name.
- A branch sees only people who sent or got an item at this branch (`customerScope`).
- Who cannot open the Customers page can still use the form: `/customers/lookup` needs only `shipments.create`.

## Why there is a special file for one branch

"All customers of my branch, sorted by number of items" is slow with normal queries. `src/modules/customers/in-branch.ts` does it with one SQL query that reads the items one time.

::: warning Two places, one rule
The rule "who belongs to my branch" is in `customerScope` and in `in-branch.ts`. When you change one, change the other.
:::
