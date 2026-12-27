# Send a message

Files: `src/modules/messages/notify.ts`, `src/modules/messages/service.ts`, `src/modules/messages/twilio.ts`.

## 1. Something happens

```code-of
src/modules/messages/notify.ts # notifyReady
```

It takes the text from Settings, fills in the words, and puts the message in the queue.

If the sender and the receiver have the same phone, the "saved" message goes out only once.

## 2. The queue is a table

```code-of
src/modules/messages/service.ts # queueMessage
```

First the row, then the sending. If the app stops right now, the row is still there, and the job finds it.

## 3. Send

```code-of
src/modules/messages/service.ts # trySend
```

- **Take the message first:** only one can change `WAITING` to `SENDING`. So it is never sent two times.
- WhatsApp first, then SMS.
- Did both fail? Keep the reason, and set the next try: after 2 minutes, then after 10 more. There are 3 tries in total (`MAX_TRIES`).
- After the last try, the branch gets an alert.

## 4. Twilio answers later

"Sent" only means that Twilio took it. Later Twilio calls `/api/v1/messages/status` and says if it arrived. We check the signature of this call, so nobody else can send it. If WhatsApp failed, SMS is tried.

## 5. The job

```code-of
src/modules/messages/service.ts # retryDue, outOfDate
```

- Messages that failed and whose time has come
- Messages that are stuck, because the app stopped in the middle
- **Before each new try:** is it still right? "Your item is ready" makes no sense when the item was picked up.

## Password codes are different

`RESET_CODE` goes out one time, only by SMS. It is never sent again by the job. An old code that comes late only confuses.

## Test without Twilio

`TWILIO_API_URL` can point to a fake Twilio. The tests start one (`tests/api/fake-twilio.ts`). Never set it on a real server.
