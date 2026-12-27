# Coming to my branch

| | |
| --- | --- |
| Page | `/incoming` (Alt + I) |
| Right | `batches.view` |
| Switch | `incoming` |
| API | `GET /incoming`, `GET /incoming/ids` |

<Picture src="incoming.webp" text="Items on the way to this branch." />

It shows all items on the way to this branch, so the branch can prepare.

## The sound

When a new item is on the way, every open page of the branch makes a sound and shows a small message. `IncomingWatcher` in `src/modules/incoming/new-items.tsx` asks `/incoming/ids` every 30 seconds. This call is very small: only ids.

It also asks while the worker looks at another browser tab. Then it says `x-background`, so the server does not count it as work. So auto logout still works.
