# Forms

A form in CargoMS has to survive real life: slow internet, two clicks, a phone call in the middle, a coworker who was faster. We have a helper for each of these.

| What can go wrong | Helper | File |
| --- | --- | --- |
| Save is pressed two times, or the answer got lost | `useFormKey()` and `once: true` | `src/lib/use-form-key.ts`, `src/lib/once.ts` |
| Save is pressed while a photo is still going | `usePhotoGoing()`, `photoGoing()` | `src/lib/use-photo-going.ts` |
| The person leaves with a half-filled form | `useLeaveGuard()` | `src/components/leave-guard.tsx` |
| A coworker changed the same thing | send only what changed: `onlyChanged()`, and `seen` | `src/lib/client.ts` |
| The login ends while typing | nothing to do, it works by itself | `src/components/login-again.tsx` |
| The page is slow and the person types already | nothing to do, it works by itself | `src/lib/typed-early.ts` |
| "1,000" or "12,5" | `typedNumber()` | `src/lib/money.ts` |
| One box is wrong | `fail(400, text, "box")` and `data-field="box"` | `src/lib/api.ts` |

## A normal form

```tsx
function AddCost({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const once = useFormKey(); // one key for this form
  const photoBusy = usePhotoGoing();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    const n = typedNumber(amount);
    if (n === null || Number.isNaN(n)) return toast.error(BAD_NUMBER);
    setBusy(true);
    try {
      await api("/costs", { body: { amount: n }, once });
      toast.ok("Saved.");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title="Add a cost">
      <Field label="Amount">
        <Input data-field="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Button onClick={save} loading={busy} disabled={photoBusy}>Save</Button>
    </Modal>
  );
}
```

This is an example, not a real file. For real ones look at `src/app/(app)/money-out/page.tsx` and at the windows in `src/modules/shipments/detail/actions.tsx`.

## Never save two times

The browser makes a key when the form opens. It sends the key with the save. The server keeps the key with the answer. When the same key comes again, the server does not save again. It sends the first answer.

Every form that **makes something new** needs this. Read how it works: [Never save two times](/code/save-once).

## Two people at the same time

Two managers open the same window. The first one changes the price, the second one changes the name. If the second one sends everything, the old price comes back.

So a window sends **only what was changed**:

```code-of
src/lib/client.ts # onlyChanged
```

For money and for shipments we do more. The screen also sends what it **saw** (`seen`, `expectTotal`, `expectDue`). The server compares. When it is not the same, it says 409 and the person sees the new number first.

## Red boxes

The server knows best what is wrong. It names the box:

```ts
fail(400, "Please type a phone number with 9 numbers.", "sender.phone");
```

`api()` finds the box with `data-field="sender.phone"`, makes it red, and puts the cursor in it. You do not write code for this. You only need the `data-field`.

## Windows

`Modal` and `SidePanel` do the hard things: Esc closes only the top window, the Back button of a phone closes the window and not the page, Tab stays inside, and the page behind does not move. When something was typed, they ask before they close. This is in `src/components/layers.tsx`.
