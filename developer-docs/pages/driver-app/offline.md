# Work without internet

This is the most important part of the app. The rule is:

> Everything the driver does is **saved on the phone first**, then sent. It is deleted from the phone only when the server answered.

```mermaid
sequenceDiagram
  participant D as Driver
  participant P as Phone
  participant S as Server
  D->>P: scans a box
  P->>P: is it in this trip? (list on the phone)
  P->>P: save in the outbox
  P->>S: send
  alt answer in 6 seconds
    S-->>P: saved
    P->>P: delete from the outbox
    P-->>D: green
  else no internet
    P-->>D: "Saved on this phone"
    Note over P: tries again every 45 seconds<br/>while the app is open
    P->>S: send again, with the time of the scan
  end
```

<Picture src="app-screens-3.webp" text="Report a problem, a form, alerts, and scans that wait for internet." />

## The outbox

`mobile/driver/lib/core/outbox.dart` holds two lists:

- `waiting`: not sent yet, the oldest first
- `problems`: the server said no. The driver must read them

### 1. Save first, then send

```code-of
mobile/driver/lib/core/outbox.dart from "Future<Sent> add(" to "_listeners.remove(id);"
```

`patience` is how long the driver waits for the answer. Without internet it is only 0.6 seconds, so scanning stays fast.

**The phone is full?** Then the app cannot keep it. It says "Not saved. This phone has no free space." It never says "saved" when it is not.

### 2. The order

```code-of
mobile/driver/lib/core/outbox.dart from "Future<void> sendScans()" to "return ready.where(light)"
```

There are two ways to the server, and they work at the same time:

- **Scans** go together, up to 100 in one call. They never wait for a photo.
- **Forms** go one by one. A form without photos goes first, so "I am late" does not wait for a heavy photo. Two waybills of one trip keep their order, so the newest number stays.

If Scanning is turned off on the website, only the scans wait. The forms still go.

### 3. What the server answers

| Answer | What the app does |
| --- | --- |
| Saved | Delete it from the phone |
| No, with a reason | Move it to `problems`. The driver reads it |
| No internet, too busy, server error | Keep it. Try later |
| A photo is too heavy for slow internet | Keep it, and go on with the next form |
| Login ended (401) | Keep **everything**. The driver logs in again, then it goes |
| App turned off (403) | Keep everything |

### 4. Never two times

What if the server saved it, but the answer got lost? Then the app sends it again.

- **Scans:** the server sees that this box was scanned already and says "ok, already". Nothing changes.
- **Forms:** each has a form key. The server sends the first answer again. See [Never save two times](/code/save-once).
- **Photos:** the address of a sent photo is kept, so it is not sent again.
- **A broken box:** the number of the item is kept with the form. So the same form goes again, also when the item was picked up since then.

## The right time

A scan at 9:00 that goes at 11:00 must say 9:00. But the clock of a phone can be wrong. So the app sends `at` (time of the scan) **and** `phoneTime` (the phone clock now). The server works out how wrong the clock is, and puts the time right. Only a scan older than one minute counts as "made without internet". A newer one gets the time of the server. See `src/app/api/v1/scan/many/route.ts`.

## Files that do not break

A phone can turn off in the middle of writing a file. So `Store` writes a new file first, and then changes the names. The old one stays as `.old`:

```code-of
mobile/driver/lib/core/store.dart from "Object? read(String name)" to "fresh.renameSync(now.path);"
```

## Two drivers, one phone

Each driver has an own list (`outbox_<id>.json`). Driver B never sends the scans of driver A. When A logs in again, they go. If B logs in while a form of A is on its way, `_check()` stops it. It waits for A. After a log out nothing more is sent.

## Half-filled forms

Cheap phones close the app while the camera is open. So a form keeps its text and photos on the phone all the time (`saveDraft`). After a restart the photo comes back into the right form (`rescuePhotos`), and "My trips" says "You did not finish".

::: warning It sends only while the app is open
There is no sending in the background. The app says so to the driver: "It goes by itself when you have internet and open the app. Do not delete the app before that."
:::
