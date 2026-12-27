# Never save two times

Files: `src/lib/once.ts` (server), `src/lib/use-form-key.ts` and `api()` in `src/lib/client.ts` (browser).

## The problem

The worker presses Save. The server saves the item. Then the internet stops, before the answer comes back. The worker sees an error and presses Save again. Without help, there are two items, and the money is taken two times.

## The idea

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  B->>S: Save, key = K1
  S->>S: K1 is new. Save it. Keep the answer with K1
  S--xB: the answer gets lost
  B->>S: Save again, key = K1
  S->>S: K1 exists. Do not save
  S-->>B: the first answer
```

The key is made when the form opens. After a good answer, the form gets a new key.

```code-of
src/lib/once.ts # once
```

Step by step:

1. Is there an old row for this key without an answer, older than 2 minutes? The server stopped in the middle. Delete it.
2. Try to make the row. `skipDuplicates` lets only **one** request make it.
3. We made it? Leave the loop and do the work.
4. Somebody else made it, and there is an answer? Give this answer. But if the form was **changed** between the two presses (`bodyHash`), say so honestly. Never say "saved" for something that is not saved.
5. No answer yet? Wait a little and look again.
6. Did the work fail? Delete the row, so the person can try again.

Rows are kept for 2 days in the table `SavedForm`.

## Use it

```ts
// Server
export const POST = route({ perm: "...", once: true }, async ({ req }) => { ... });

// Screen
const once = useFormKey();
await api("/things", { body, once });
```

**Every form that makes something new needs both.** For a change of something that exists you do not need it: saving the same change two times does no harm.
