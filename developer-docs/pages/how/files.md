# Photos and files

## What people upload

| Folder | What | Who can see it |
| --- | --- | --- |
| `proof` | Photo of a bank transfer, a bill, an air waybill | Logged in |
| `items` | Photo of an item | Logged in |
| `damage` | Photo of a broken box | Logged in |
| `branding` | Logo and login picture | Everybody |

## The way of a photo

```mermaid
flowchart LR
  A["Phone camera"] --> B["Browser makes it<br/>smaller"]
  B --> C["POST /uploads"]
  C --> D["Server looks at the<br/>first bytes: a real picture?"]
  D --> E["Saved with<br/>a new name"]
  E --> F["The form gets<br/>the address of the file"]
```

1. The browser makes the photo smaller (`shrinkImage`, 1600 points at most). So it goes fast on slow internet.
2. `upload()` in `src/lib/client.ts` sends it.
3. `src/app/api/v1/uploads/route.ts` checks the right, the size (6 MB) and the number (200 in one hour for each worker).
4. `sniffImage` looks **inside** the file. We never trust the name or the type that the browser sends.
5. `saveFile` gives it a new name and keeps it.
6. The form saves only the address, like `/api/v1/files/proof/...`.

Rules for the address: use `photoUrl()` from `src/lib/limits.ts` in the Zod form. It takes only files of our own system. A link to another website is refused.

## Where they are kept

`STORAGE` in `.env` decides:

- `local`: a folder on the server (`UPLOAD_DIR`). The daily backup copies it.
- `s3`: cloud storage, like Cloudflare R2 or Amazon S3. We send the files with a small own code, without a big library.

Both ways are in `src/lib/storage.ts`.

## Who may open a photo

`src/app/api/v1/files/[...path]/route.ts` gives the photos. It cleans the name first, then it decides by the folder. Photos never run scripts: they have their own strict safety header (`FILE_POLICY` in `src/lib/csp.ts`).

::: warning An SVG can hold a program
SVG is allowed only for the logo, and only when it has no scripts inside.
:::

## Other files

| What | How it is made |
| --- | --- |
| QR codes | `src/lib/qr.ts`, as SVG lines. Fast, and sharp on paper |
| Excel and PDF | `src/modules/reports/export.ts` with exceljs and pdfkit |
| Fonts for PDF | `assets/fonts`, also for Amharic and Arabic letters |
| Icons for the phone app | `src/lib/phone-app.ts`, made from the logo |
