# Messages to customers

WhatsApp first. If it does not work, SMS. We use the company **Twilio** for both.

| | |
| --- | --- |
| Page | `/messages` |
| Rights | `messages.view`, `messages.resend` |
| Switches | `messages`, `reset_sms` |
| API | `/messages`, `/messages/stats`, `/messages/:id/resend`, `/messages/test`, `/messages/status` (Twilio calls this one) |
| Table | `MessageLog` |
| Settings | Settings > Message texts, and Settings > Messages (Twilio) |

<Picture src="messages.webp" text="Every message, with its state and its price." />

## Which messages

| Kind | Who gets it | When |
| --- | --- | --- |
| `SAVED_SENDER` | Sender | Item is saved |
| `SAVED_RECEIVER` | Receiver | Item is saved |
| `READY` | Receiver | All boxes are at the pickup branch |
| `PICKED_UP` | Sender | Item was given out |
| `RETURN` | Sender | The item goes back |
| `REMINDER` | Receiver | Only if the owner turned it on |
| `RESET_CODE` | Worker | Forgot the password. Only SMS, only one try |
| `TEST` | You | Test from Settings |

## The states

```mermaid
stateDiagram-v2
  direction LR
  [*] --> WAITING
  WAITING --> SENDING
  SENDING --> SENT
  SENDING --> FAILED
  FAILED --> SENDING: again after some minutes, 3 times
  SENT --> FAILED: Twilio says later it did not arrive
  [*] --> OFF: feature off, or no Twilio
```

After the last try the branch gets an alert: "Please call the customer".

## Rules

- **Short.** One SMS has 160 letters. A longer text costs two.
- The name of the sender is never in the message to the receiver.
- The texts have words like `{code}` and `{branch}`. `fillText` fills them.
- Tracking is off? Then the sentence with the link is taken out (`withoutLink`).
- An old message is not sent again when it is wrong by now: the item was picked up, or a newer message exists (`outOfDate`).
- The same message can be sent 4 times in one hour at most.
- A message is **never** sent inside a database transaction.

## WhatsApp templates

WhatsApp does not take free text when the customer did not write first. Each kind needs a template that WhatsApp approved. The numbers of the templates are typed in Settings. How to make them: `docs/MESSAGES.md`.

The code, step by step: [Send a message](/code/send-message).

## Files

| File | What it does |
| --- | --- |
| `src/modules/messages/notify.ts` | Which text for which event |
| `src/modules/messages/service.ts` | The queue: send, try again |
| `src/modules/messages/twilio.ts` | Talks to Twilio |
| `src/modules/messages/twilio-config.ts` | The keys, locked in the database |
