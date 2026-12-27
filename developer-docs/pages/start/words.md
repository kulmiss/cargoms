# Words we use

The same word always means the same thing: on the screen, in the code and in the database. Please do not invent a second word for one thing.

## The business

| Word | What it means | In the code |
| --- | --- | --- |
| **Shipment**, **item** | What one sender gives us for one receiver. It has one code and one or more boxes. On screens and in messages we say "item". In the code we say `Shipment` | table `Shipment` |
| **Box** | One package with one sticker | table `Box` |
| **Code** | The number of a shipment: `ADD-48213`. The letters are the sending city | `Shipment.code` |
| **Item tag** | What is inside a box, like "Clothes". Not the price category ("Small box") | table `ItemTag`, `Box.tagNames` |
| **Box code** | The code and the number of the box: `ADD-48213-2` | made from `code` and `Box.number` |
| **Flight batch**, **batch** | A list of items that go to one city on one flight | table `Batch`, code like `B-ADD-0001` |
| **Trip** | A batch in the eyes of a driver | page `/trips` |
| **Origin** | The sending branch or city | `originBranch` |
| **Destination** | The pickup branch or city | `destBranch` |
| **Air waybill** | The paper number from the airline | `Batch.awbNumber` |
| **Payer** | Who pays: the sender now, or the receiver at pick up | `Shipment.payer` |
| **Payment type** | A way to pay: cash, a bank, mobile money | table `PaymentType` |
| **Money check** | At the end of the day the manager counts the money and locks the day | table `MoneyCheck` |
| **Money out** | Costs, and cash that was taken to the bank | table `MoneyOut` |
| **Refund** | Money goes back to the customer. The owner must say yes | table `OwnerRequest` |
| **Return** | The item goes back to the sender | table `OwnerRequest` |
| **Trip back** | A new free shipment that carries a returned item home | `Shipment.returnOfId` |
| **Not picked up** | The item waits too long at the pickup branch | `OwnerRequest` |
| **Lost** | A box that never came. A manager marked it | `Box.lostAt` |
| **Late** | The item is slower than normal on its route | `Shipment.lateAlertAt`, `Shipment.normalEndAt` |
| **Supplies** | Bags, tape, pens | tables `Supply...` |

## The people

| Word | What it means |
| --- | --- |
| **Worker** | Everybody who can log in. In the code: `User` |
| **Role** | A name with a list of rights, like "Branch manager" |
| **Right** | One thing a person may do. In the code: `perm` or permission, like `shipments.create` |
| **Sees all branches** | The person works for the whole company. In the code: `allBranches` |
| **Super admin** | The one with every right. Sets up the system |

## The system

| Word | What it means |
| --- | --- |
| **Feature** | A part that can be turned off, like "Money out" |
| **Module** | A folder in `src/modules` with the code of a feature |
| **Route** | A file that answers an API address |
| **Service** | A file with rules and database work, without screens |
| **Job** | Work that the server does by itself again and again |
| **Alert** | A line under the bell, for workers |
| **Message** | An SMS or WhatsApp text, for customers |
| **Watchdog** | The page and the jobs that look for strange things and problems |
| **Activity Log** | The list of who did what. It cannot be changed |
| **Demo** | A second website with made-up data |
| **Staging** | A full copy of the server setup, to test before going live |
