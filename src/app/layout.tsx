import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSettings, companyName } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings().catch(() => null);
  const name = companyName(s?.branding.name);
  return {
    title: { default: name, template: `%s · ${name}` },
    description: s?.branding.slogan,
    icons: s?.branding.logoUrl ? [{ url: s.branding.logoUrl }] : [{ url: "/icon.svg" }],
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1220" };

// Public pages (/track, /t/CODE, /branches, /welcome, /how-it-works, ...) always stay light.
const themeScript = `try{var p=location.pathname;var t=localStorage.getItem('theme');if(!/^\\/(track|t\\/|branches|welcome|how-it-works|cannot-send|about|contact)/.test(p)&&(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches)))document.documentElement.classList.add('dark')}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings().catch(() => null);
  const brand = s?.branding.brandColor ?? "#2563eb";
  return (
    <html lang="en" suppressHydrationWarning style={{ ["--brand" as string]: brand }}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
