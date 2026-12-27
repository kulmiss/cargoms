# App on the phone

Workers can put the staff website on their phone like an app. It is the same website, with its own icon and without the browser bar.

| | |
| --- | --- |
| Files | `src/app/staff.webmanifest`, `src/app/app-icon`, `src/lib/phone-app.ts`, `src/components/install-app.ts` |

- The name, the icon and the color come from Settings > Branding.
- Only the staff pages and the login page offer it. Customers are not asked.
- Phones allow it only on a real https address.
- **It has no offline mode, on purpose.** Old numbers on the screen would be dangerous for money.

This is not the [driver app](/driver-app/overview). That one is a real Android app.

<div class="side-by-side">
<Picture src="phone-home.webp" text="Home" phone />
<Picture src="phone-scan.webp" text="Scan" phone />
</div>
