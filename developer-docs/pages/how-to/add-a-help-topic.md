# Add a help topic

The Help page shows each person only what they can use. A topic has rights and a feature, the same as a page.

**1. Pick the file** for the people who need it:

| File | For |
| --- | --- |
| `src/modules/help/topics-general.ts` | Everybody |
| `src/modules/help/topics-counter.ts` | Counter workers |
| `src/modules/help/topics-manager.ts` | Branch managers |
| `src/modules/help/topics-driver.ts` | Drivers |
| `src/modules/help/topics-owner.ts` | Owner and super admin |

**2. Write the topic:**

```ts
{
  id: "found",
  part: "role",
  perm: ["found.add"],
  feature: "found",
  title: "Write down a lost thing",
  sub: "For things people forgot at the branch.",
  page: { href: "/found", label: "Open Lost and found" },
  blocks: [
    { steps: ['Press "Add a thing".', "Type what it is.", 'Press "Save".'] },
    { tip: "Take a photo. It helps to find the person." },
  ],
},
```

The kinds of blocks:

```code-of
src/modules/help/types.ts # HelpBlock, HelpWho, HelpTopic
```

**3. Run the test:** `npm test`. `tests/help.test.ts` checks the topics.

## Good help

- One topic answers one question: "How do I ...?"
- Use the exact words of the buttons, in quotes. When you change a button, search for its old name in `src/modules/help`.
- Say what happens after the last step.
- Do not write "the owner" in a topic for workers. Write "your manager" or "the main office".
