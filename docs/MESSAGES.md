# Messages (WhatsApp and SMS)

CargoMS sends 3 short messages:

| When | To | Text (you can change it in Settings → Message texts) |
|---|---|---|
| Shipment saved | Sender and receiver | Code and a tracking link. The receiver message has no sender name. |
| Item scanned in at the pickup branch | Receiver | Ready to pick up: code and branch. |
| Item picked up | Sender | The item was collected. |

How sending works:

1. We try **WhatsApp** first.
2. If WhatsApp fails, we send an **SMS**.
3. If both fail, we try again after 2, 10 and 30 minutes.
4. If it still fails, the branch gets an alert in the bell. Workers can press **Resend**.

The system works without messages. If Twilio is not set up, or the "WhatsApp and SMS" feature is OFF, messages are saved as "Not sent".

## What the owner must do (one time)

1. Make a **Twilio** account (https://www.twilio.com). The company pays Twilio for each message.
2. Buy a phone number (for SMS) or a Messaging Service, and connect a **WhatsApp sender** (your business WhatsApp number).
3. Put these in the `.env` file:

```
TWILIO_ACCOUNT_SID="AC..."
TWILIO_AUTH_TOKEN="..."
TWILIO_WHATSAPP_FROM="whatsapp:+2519..."
TWILIO_SMS_FROM="+1..."      (or a Messaging Service ID that starts with MG)
APP_URL="https://your-domain"   (needed for links and delivery reports)
```

4. Start CargoMS again. Go to **Messages → Send a test**.

## Important: WhatsApp templates

WhatsApp only allows a business to **start** a chat with a **template** that WhatsApp approved.
Plain text works only in the Twilio test sandbox, or within 24 hours after the customer wrote to you.

So, for real use:

1. In Twilio, open **Content Template Builder** and make 4 templates (one per message).
2. Use these places in the text: `{{1}}` = code, `{{2}}` = pickup branch, `{{3}}` = tracking link, `{{4}}` = company name.
   Example: `{{4}}: Your item {{1}} is ready. Come to {{2}} with this code and your ID.`
3. Send them for WhatsApp approval (usually a few hours to a few days).
4. Put the template IDs (they start with `HX`) in `.env`:

```
TWILIO_CONTENT_SAVED_SENDER="HX..."
TWILIO_CONTENT_SAVED_RECEIVER="HX..."
TWILIO_CONTENT_READY="HX..."
TWILIO_CONTENT_PICKED_UP="HX..."
```

Note: when a template is used for WhatsApp, the WhatsApp text comes from the template in Twilio. The texts in Settings are still used for SMS.

## Delivery reports

If `APP_URL` starts with `https://`, Twilio tells CargoMS when a WhatsApp message was not delivered. CargoMS then sends it by SMS.

## Cost

The Messages page shows how many messages were sent each month and what they cost (the price Twilio reports, in US dollars).
