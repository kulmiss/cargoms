# Week 1: a learning plan

You know how to code. This plan helps you learn **our** system. Each day has something to read and something small to do.

## Day 1: use it

- Read [What is CargoMS?](/start/what-is-cargoms) and run it: [Day 1](/start/first-day).
- Do one full trip of a box in the demo.
- Read [Words we use](/start/words).

## Day 2: the shape of the code

- Read [The big picture](/how/big-picture), [Folders](/how/folders) and [The life of one request](/how/request).
- **Do:** open the Alerts page. Find its screen file, its API file and its table. Follow one click from the button to the database.

## Day 3: rights, switches and screens

- Read [Who may do what](/how/access), [Feature switches](/how/switches) and [Screens](/how/screens).
- **Do:** turn off "Money out" on the Feature Switches page. See what goes away. Turn it on again.

## Day 4: money and scans

- Read [The steps of an item](/how/item-steps).
- Read [Work out a price](/code/price), [Save a shipment](/code/save-shipment) and [Scan a box](/code/scan).
- **Do:** write down what happens in the database when one box is scanned in. Then look with `npx prisma studio` if you were right.

## Day 5: change something

- Read [Before you start a change](/how-to/before-you-start) and [Rules for code](/rules/code).
- **Do:** add a small setting or a help topic with a recipe from [How to](/how-to/add-a-setting). Run the checks. Then throw the change away, or open a pull request.

## After the first week

Read these before you touch the part:

| You want to change | Read first |
| --- | --- |
| Anything with money | All of [Key code](/code/about), and [Two people at the same moment](/code/same-moment) |
| Login or rights | [Security](/how/security), [Log in](/code/login) |
| Tables in the database | [Change the database](/how-to/change-the-database) |
| The server | [How the server is built](/server/overview) |
| The driver app | [Driver app](/driver-app/overview) |

::: tip The most useful file
`docs/DECISIONS.md` has every rule the owner decided, with the date and the reason. When you think "this is strange", search there first. It is very often on purpose.
:::
