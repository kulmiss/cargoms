"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu, Moon, Search, Sun, KeyRound, X, Package, User as UserIcon, UserCog } from "lucide-react";
import { AppProvider, useApp, type AppData } from "./app-context";
import { NAV } from "./nav";
import { api, fetcher } from "@/lib/client";
import { Badge, Button, Field, Input, Modal, ToastProvider, clsx, useToast } from "./ui";

export function AppShell({ value, children }: { value: AppData; children: ReactNode }) {
  return (
    <AppProvider value={value}>
      <ToastProvider>
        <Frame>{children}</Frame>
      </ToastProvider>
    </AppProvider>
  );
}

function useNav() {
  const { can, on } = useApp();
  return NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => (!i.feature || on(i.feature)) && (!i.perm || [i.perm].flat().some(can))),
  })).filter((g) => g.items.length);
}

/**
 * Can this person open this page? We use the same rules as the menu.
 * (The data is always protected by the server too. This stops people from seeing empty pages of other roles.)
 */
function usePageBlock(path: string): "perm" | "feature" | null {
  const { can, on } = useApp();
  const item = NAV.flatMap((g) => g.items)
    .filter((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!item) return null;
  if (item.feature && !on(item.feature)) return "feature";
  if (item.perm && ![item.perm].flat().some(can)) return "perm";
  return null;
}

function NotAllowed({ reason }: { reason: "perm" | "feature" }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg font-semibold">{reason === "perm" ? "You are not allowed to open this page." : "This part of the system is turned off."}</h1>
      <p className="mt-2 text-sm text-slate-500">{reason === "perm" ? "Your role cannot use this page. If you need it, ask your manager or the owner." : "Ask the super admin to turn it on."}</p>
      <Link href="/" className="mt-4 inline-block text-sm font-medium text-brand">Go to the home page</Link>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const app = useApp();
  const [collapsed, setCollapsed] = useState(app.user.prefs.menu === "icons");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();

  useEffect(() => setMobileOpen(false), [path]);
  const blocked = usePageBlock(path);
  useIdleLogout(app.idleLogoutMinutes);

  // Keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (!app.features.shortcuts || !e.altKey) return;
      const k = e.key.toLowerCase();
      const map: Record<string, string> = { n: "/shipments/new", s: "/shipments", p: "/pickup", c: "/scan", h: "/", b: "/batches", i: "/incoming" };
      if (map[k]) {
        e.preventDefault();
        router.push(map[k]);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [app.features.shortcuts, router]);

  const toggleMenu = () => {
    const next = !collapsed;
    setCollapsed(next);
    void api("/me/prefs", { method: "PATCH", body: { menu: next ? "icons" : "full" } }).catch(() => {});
  };

  return (
    <div className="min-h-screen">
      {app.demo && <div className="bg-amber-400 px-3 py-1 text-center text-xs font-medium text-amber-950">This is the DEMO website. All data here is not real.</div>}
      <Sidebar collapsed={collapsed} onToggle={toggleMenu} className="hidden lg:flex" />
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <Sidebar collapsed={false} className="relative flex" onClose={() => setMobileOpen(false)} />
        </div>
      )}
      <div className={clsx("transition-[padding]", collapsed ? "lg:pl-16" : "lg:pl-60")}>
        <Topbar onMenu={() => setMobileOpen(true)} onSearch={() => setSearchOpen(true)} />
        <main className="mx-auto max-w-[1600px] p-3 sm:p-5">{blocked ? <NotAllowed reason={blocked} /> : children}</main>
      </div>
      <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function Sidebar({ collapsed, onToggle, className, onClose }: { collapsed: boolean; onToggle?: () => void; className?: string; onClose?: () => void }) {
  const groups = useNav();
  const path = usePathname();
  const { branding } = useApp();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || (path.startsWith(href + "/") && !(href === "/shipments" && path === "/shipments/new")));
  return (
    <aside className={clsx("fixed inset-y-0 left-0 z-30 flex-col bg-side text-slate-300", collapsed ? "w-16" : "w-60", className)}>
      <div className="flex h-14 items-center gap-2 border-b border-white/5 px-3">
        {branding.logoUrl ? <img src={branding.logoUrl} alt="" className="h-8 w-8 rounded object-contain" /> : <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand font-bold text-white">{branding.name.slice(0, 1)}</div>}
        {!collapsed && <span className="truncate font-semibold text-white">{branding.name}</span>}
        {onClose && <button onClick={onClose} className="ml-auto rounded p-1 hover:bg-white/10" aria-label="Close menu"><X className="h-5 w-5" /></button>}
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {groups.map((g) => (
          <div key={g.label} className="mb-4">
            {!collapsed && <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{g.label}</div>}
            {g.items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                prefetch
                title={collapsed ? i.label : undefined}
                className={clsx("mb-0.5 flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition", active(i.href) ? "bg-brand text-white" : "hover:bg-white/5 hover:text-white", collapsed && "justify-center")}
              >
                <i.icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{i.label}</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {onToggle && (
        <button onClick={onToggle} className="flex h-11 items-center gap-2 border-t border-white/5 px-4 text-xs text-slate-400 hover:text-white" title={collapsed ? "Show full menu" : "Show icons only"}>
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Icons only</>}
        </button>
      )}
    </aside>
  );
}

function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { user } = useApp();
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:px-5 dark:border-slate-800 dark:bg-slate-900/90">
      <button onClick={onMenu} className="rounded-lg p-2 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      <button onClick={onSearch} className="flex h-9 min-w-0 flex-1 max-w-md items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800">
        <Search className="h-4 w-4" />
        <span className="truncate">Search code, phone or name</span>
        <span className="kbd ml-auto hidden sm:inline">Ctrl K</span>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {user.branchName && <span className="hidden md:block"><Badge color="blue">{user.branchName}</Badge></span>}
        <ThemeSwitch />
        <BellButton />
        <UserMenu />
      </div>
    </header>
  );
}

export function ThemeSwitch() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const flip = () => {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    localStorage.setItem("theme", d ? "dark" : "light");
  };
  return (
    <button onClick={flip} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" title={dark ? "Light mode" : "Dark mode"} aria-label="Change light or dark">
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function BellButton() {
  const { data, mutate } = useSWR("/alerts?count=1", fetcher, { refreshInterval: 30_000 });
  const [open, setOpen] = useState(false);
  const unread = data?.unread ?? 0;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Alerts">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && <AlertsPopover onClose={() => { setOpen(false); mutate(); }} />}
    </div>
  );
}

function AlertsPopover({ onClose }: { onClose: () => void }) {
  const { data, mutate } = useSWR("/alerts", fetcher);
  const { date } = useApp();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    setTimeout(() => document.addEventListener("click", h));
    return () => document.removeEventListener("click", h);
  }, [onClose]);
  const open = async (a: { id: string; link?: string | null }) => {
    await api(`/alerts/${a.id}`, { method: "POST" }).catch(() => {});
    onClose();
    if (a.link) router.push(a.link);
  };
  return (
    <div ref={ref} className="card absolute right-0 top-11 z-50 w-[min(92vw,380px)] shadow-xl animate-pop-in">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <span className="text-sm font-semibold">Alerts</span>
        <button className="text-xs text-brand hover:underline" onClick={async () => { await api("/alerts", { method: "POST" }); mutate(); }}>Mark all as read</button>
      </div>
      <div className="max-h-96 overflow-y-auto">
        {!data ? <div className="p-4 text-sm text-slate-500">Loading...</div> : data.alerts.length === 0 ? <div className="p-6 text-center text-sm text-slate-500">No alerts. All is good.</div> : data.alerts.slice(0, 20).map((a: any) => (
          <button key={a.id} onClick={() => open(a)} className={clsx("block w-full border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800", !a.read && "bg-brand-50/60 dark:bg-slate-800/60")}>
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className={clsx("h-2 w-2 shrink-0 rounded-full", a.level === "danger" ? "bg-red-500" : a.level === "warn" ? "bg-amber-500" : "bg-blue-500")} />
              <span className="truncate">{a.title}</span>
            </div>
            {a.body && <div className="mt-0.5 line-clamp-2 pl-4 text-xs text-slate-500">{a.body}</div>}
            <div className="mt-0.5 pl-4 text-[11px] text-slate-400">{date(a.createdAt, true)}</div>
          </button>
        ))}
      </div>
      <Link href="/alerts" onClick={onClose} className="block px-3 py-2 text-center text-xs text-brand hover:underline">See all alerts</Link>
    </div>
  );
}

function UserMenu() {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  const logout = async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    location.href = "/login";
  };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden text-left text-xs leading-tight md:block">
          <span className="block font-medium">{user.name}</span>
          <span className="text-slate-500">{user.roleName}</span>
        </span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="card absolute right-0 top-12 z-50 w-56 p-1 shadow-xl animate-pop-in">
            <div className="px-3 py-2 text-xs text-slate-500">{user.phone}</div>
            <button onClick={() => { setPw(true); setOpen(false); }} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"><KeyRound className="h-4 w-4" /> Change my password</button>
            <button onClick={logout} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><LogOut className="h-4 w-4" /> Log out</button>
          </div>
        </>
      )}
      <ChangePassword open={pw} onClose={() => setPw(false)} />
    </div>
  );
}

function ChangePassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api("/auth/password", { body: { current, password } });
      toast.ok("Your password is changed.");
      onClose();
      setCurrent("");
      setPassword("");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Change my password" footer={<Button loading={busy} onClick={save}>Save</Button>}>
      <div className="space-y-3">
        <Field label="Password now"><Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" /></Field>
        <Field label="New password" hint="At least 6 letters or numbers."><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
      </div>
    </Modal>
  );
}

// ---------- Quick search (on every page) ----------
function QuickSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [deb, setDeb] = useState("");
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => setDeb(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { if (!open) setQ(""); }, [open]);
  const { data, isLoading } = useSWR(open && deb.length >= 2 ? `/search?q=${encodeURIComponent(deb)}` : null, fetcher, { keepPreviousData: true });
  const results = useMemo(() => {
    const out: { key: string; href: string; icon: ReactNode; title: string; sub: string; badge?: string }[] = [];
    for (const s of data?.shipments ?? []) out.push({ key: "s" + s.id, href: `/shipments?open=${s.id}`, icon: <Package className="h-4 w-4" />, title: s.code, sub: `${s.sender} → ${s.receiver}`, badge: s.statusLabel });
    for (const c of data?.customers ?? []) out.push({ key: "c" + c.id, href: `/shipments?q=${encodeURIComponent(c.phone)}`, icon: <UserIcon className="h-4 w-4" />, title: c.name, sub: c.phone });
    for (const u of data?.workers ?? []) out.push({ key: "u" + u.id, href: `/workers?open=${u.id}`, icon: <UserCog className="h-4 w-4" />, title: u.name, sub: `Worker · ${u.phone}` });
    return out;
  }, [data]);
  const [sel, setSel] = useState(0);
  useEffect(() => setSel(0), [results.length]);
  const go = (href: string) => { onClose(); router.push(href); };
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-3 pt-[10vh] animate-fade-in" onMouseDown={onClose}>
      <div className="card w-full max-w-xl overflow-hidden shadow-2xl animate-pop-in" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            className="h-12 flex-1 bg-transparent text-sm outline-none"
            placeholder="Type a code (ADD-48213), phone or name"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              if (e.key === "Enter" && results[sel]) go(results[sel].href);
            }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-1">
          {deb.length < 2 ? <p className="p-4 text-center text-sm text-slate-500">Type at least 2 letters or numbers.</p> : isLoading && !data ? <p className="p-4 text-center text-sm text-slate-500">Searching...</p> : results.length === 0 ? <p className="p-4 text-center text-sm text-slate-500">Nothing found.</p> : results.map((r, i) => (
            <button key={r.key} onMouseEnter={() => setSel(i)} onClick={() => go(r.href)} className={clsx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", i === sel && "bg-slate-100 dark:bg-slate-800")}>
              <span className="text-slate-400">{r.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block truncate text-xs text-slate-500">{r.sub}</span>
              </span>
              {r.badge && <Badge>{r.badge}</Badge>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- Auto logout after no use ----------
function useIdleLogout(minutes: number) {
  useEffect(() => {
    if (!minutes) return;
    let last = Date.now();
    const bump = () => (last = Date.now());
    const evs = ["mousemove", "keydown", "touchstart", "scroll", "click"];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(async () => {
      if (Date.now() - last > minutes * 60_000) {
        clearInterval(t);
        await api("/auth/logout", { method: "POST" }).catch(() => {});
        location.href = "/login?idle=1";
      }
    }, 15_000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [minutes]);
}
