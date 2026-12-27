# Add or change a message

These are the WhatsApp and SMS messages to customers. **Each one costs money.** Ask the owner before you add one.

## Change the words

You need no code. Settings > Message texts. The words in `{ }` are filled in by the system: `{company}`, `{code}`, `{branch}`, `{link}`.

The first texts are in `messageTexts` in `src/lib/settings.ts`. When the owner saved other words, a change there does nothing.

::: warning WhatsApp templates
If a WhatsApp template is set for this message, WhatsApp sends the words of the **template**, not the ones from Settings. The template must be changed in Twilio, and WhatsApp must say yes. See `docs/MESSAGES.md`.
:::

## Add a new message

**1. The words.** Add a name and a text to `messageTexts` in `src/lib/settings.ts`. Keep it short: a long SMS is counted as two or three messages. Amharic letters make it long faster.

**2. The box in Settings.** Add it to `src/modules/settings/ui/texts.tsx`, and to the Zod schema in `src/app/api/v1/settings/route.ts`.

**3. The kind.** Add a new kind to the type `Kind` in `src/modules/messages/service.ts`. The Messages page shows it, so give it an easy name there too.

**4. The function** in `src/modules/messages/notify.ts`. The small helper `send` does most of the work:

```code-of
src/modules/messages/notify.ts # send, notifyReminder
```

**5. "Send again".** Add the kind to `TEXT_OF` in the same file. If it goes to the receiver, add it to `phoneNow` too.

**6. A WhatsApp template** (if needed): add the kind to `TEMPLATE_KINDS` in `src/modules/messages/twilio-config.ts`, and a `TWILIO_CONTENT_...` line in `.env.example`.

**7. Call it.** Always **after** the database transaction, never inside. If the save fails, no message may go out.

**8. Test it.** The API tests have a pretend Twilio: `tests/api/fake-twilio.ts`. Examples are in `tests/api/messages.test.ts`.

How sending and trying again works: [Send a message](/code/send-message).
