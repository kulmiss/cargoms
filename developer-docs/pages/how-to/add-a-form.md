# Add a form

First read [Forms](/how/forms). It has a full example. This is the short list to check your form.

## On the screen

- [ ] It is in a `Modal` with a "Cancel" button and one main button.
- [ ] Each box has a `Field` with a label. A placeholder is not a label.
- [ ] Each box has `data-field="name"`, the same name as in the Zod schema. Then the server can mark it red.
- [ ] Numbers go through `typedNumber()`. Text boxes for numbers have `inputMode="decimal"` or `"numeric"`.
- [ ] A date is a `DateBox`.
- [ ] The button shows `loading` while it saves.
- [ ] It makes something new: `useFormKey()` and `api(..., { once })`.
- [ ] It changes something: `onlyChanged()`, so an old window does not undo the work of a coworker.
- [ ] It has a photo: `usePhotoGoing()` for the button **and** `photoGoing()` before the save.
- [ ] It is a page and not a window: `useLeaveGuard()`.
- [ ] A list to pick from can be empty: `AddFirst` tells what is missing.
- [ ] Errors: `toast.error(errorText(e))`.

## On the server

- [ ] `once: true` in `route()` when it makes something new.
- [ ] A Zod schema with a biggest length for every text (`MAX_TEXT` in `src/lib/limits.ts`).
- [ ] Money with `money("The amount")`, and photos with `photoUrl()`, both from `src/lib/limits.ts`.
- [ ] Everything is checked again: the branch, the money type, the rights.
- [ ] An amount the person **saw** is sent too, and compared (`seen`, `expectDue`, `expectTotal`).

## Try to break it

1. Press Save two times, very fast.
2. Turn the internet off, press Save, turn it on, press Save again.
3. Open the form in two tabs. Save in both.
4. Type `1,000`, `12,5`, `-5`, `abc` and 5,000 letters.
5. Close the window with half a form.
6. Log out in another tab. Then save.
