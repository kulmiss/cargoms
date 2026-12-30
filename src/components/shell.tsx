"use client";
import { PASSWORD_HINT } from "@/lib/password-hint";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import useSWR from "swr";
import {
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Mail,
  Menu,
  Moon,
  PanelLeft,
  Search,
  Sun,
  KeyRound,
  Package,
  User as UserIcon,
  UserCog,
  X,
} from "lucide-react";
import { AppProvider, useApp, type AppData } from "./app-context";
import { typeAgain } from "@/lib/typed-early";
import { NAV } from "./nav";
import { BottomBar } from "./bottom-bar";
import { PhoneMenu } from "./phone-menu";
import { IncomingWatcher } from "@/modules/incoming/new-items";
import { kindsFor } from "@/modules/email/kinds";
import { MyEmails } from "@/modules/email/ui/my-emails";
import { api, fetcher, errorText } from "@/lib/client";
import type { ApiData } from "@/lib/api-types";
import type { GET as AlertsGet } from "@/app/api/v1/alerts/route";
import type { GET as SearchGet } from "@/app/api/v1/search/route";

type Alerts = ApiData<typeof AlertsGet>;
import { Badge, Button, Field, Input, Modal, ToastProvider, clsx, useToast } from "./ui";
import { useCanOpen, usePageRule } from "./can-open";
import { useEsc, useStillPage } from "./layers";
import { leaveTo } from "./leave-guard";
import { LoadProblemProvider } from "./load-problem";
import { UpdatingScreen } from "./updating";
import { IdleLogout, LoginAgain, pressLogOut } from "./login-again";

export function AppShell({ value, early, children }: { value: AppData; early: boolean; children: ReactNode }) {
  return (
    <AppProvider value={value}>
      <ToastProvider>
        <LoadProblemProvider early={early}>
          <IncomingWatcher />
          <Frame>{children}</Frame>
        </LoadProblemProvider>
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

function NotAllowed({ reason }: { reason: "perm" | "feature" }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg font-semibold">
        {reason === "perm" ? "You are not allowed to open this page." : "This part of the system is turned off."}
      </h1>
      <p className="mt-2 text-sm text-slate-500">
        {reason === "perm"
          ? "Your role cannot use this page. If you need it, ask your manager."
          : "Ask the super admin to turn it on."}
      </p>
      <Link href="/" className="mt-4 inline-block text-sm font-medium text-brand">
        Go to the home page
      </Link>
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

  useEffect(typeAgain, []);
  useEffect(() => setMobileOpen(false), [path]);
  useEsc(mobileOpen, () => setMobileOpen(false), true);
  useStillPage(mobileOpen);
  const groups = useNav();
  const blocked = usePageRule()(path);

  // Keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (!app.features.shortcuts || !e.altKey) return;
      const k = e.key.toLowerCase();
      const map: Record<string, string> = {
        n: "/shipments/new",
        s: "/shipments",
        p: "/pickup",
        c: "/scan",
        h: "/",
        b: "/batches",
        i: "/incoming",
      };
      if (map[k]) {
        e.preventDefault();
        leaveTo(() => router.push(map[k]));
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
    // --head = the height of the top part that stays on screen (demo banner + top bar).
    // The side menu and other sticky boxes start below it, so nothing is covered.
    <div id="staff-look" className="min-h-screen" style={{ "--head": app.demo ? "5rem" : "3.5rem" } as CSSProperties}>
      {/* Only the keyboard shows this button: it jumps over the whole menu. */}
      <button
        onClick={() => document.getElementById("page")?.focus()}
        className="no-print sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Go to the page
      </button>
      <div className="no-print sticky top-0 z-40">
        {app.demo && (
          <div
            data-testid="demo-banner"
            className="h-6 truncate bg-amber-400 px-3 text-center text-xs font-medium leading-6 text-amber-950"
          >
            This is the DEMO website. All data here is not real.
          </div>
        )}
        <Topbar onMenu={() => setMobileOpen(true)} onToggle={toggleMenu} onSearch={() => setSearchOpen(true)} />
      </div>
      <Sidebar
        collapsed={collapsed}
        onToggle={toggleMenu}
        onSearch={() => setSearchOpen(true)}
        className="no-print hidden lg:flex lg:top-[var(--head)]"
      />
      {mobileOpen && (
        <PhoneMenu
          groups={groups}
          onSearch={() => {
            setMobileOpen(false);
            setSearchOpen(true);
          }}
          onClose={() => setMobileOpen(false)}
        />
      )}
      <div className={clsx("transition-[padding] print:pl-0!", collapsed ? "lg:pl-[68px]" : "lg:pl-60")}>
        <main
          id="page"
          tabIndex={-1}
          className="mx-auto max-w-[1600px] p-3 outline-none sm:p-5 max-lg:not-print:not-short:pb-24!"
        >
          {blocked ? <NotAllowed reason={blocked} /> : children}
        </main>
      </div>
      <BottomBar onMenu={() => setMobileOpen(true)} menuOpen={mobileOpen} />
      <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <LoginAgain />
      <UpdatingScreen />
      <IdleLogout minutes={app.idleLogoutMinutes} />
    </div>
  );
}

/** Which menu groups are closed. Kept on this computer only. */
function useClosedGroups() {
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    try {
      setClosed(JSON.parse(localStorage.getItem("menu-closed") || "[]"));
    } catch {}
  }, []);
  const flip = (g: string) =>
    setClosed((c) => {
      const next = c.includes(g) ? c.filter((x) => x !== g) : [...c, g];
      localStorage.setItem("menu-closed", JSON.stringify(next));
      return next;
    });
  return [closed, flip] as const;
}

function Sidebar({
  collapsed,
  onToggle,
  onSearch,
  className,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onSearch: () => void;
  className?: string;
}) {
  const groups = useNav();
  const path = usePathname();
  const { branding } = useApp();
  const [closed, flip] = useClosedGroups();
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  const matches = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  // Only the closest menu item is marked (on /workers/online: "Online now", not "Workers" too).
  const active = (href: string) =>
    matches(href) && !hrefs.some((h) => h.length > href.length && h.startsWith(href + "/") && matches(h));
  // The page you are on can be far down in the menu (or outside a small screen). Bring it into view.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = nav.current;
    const on = box?.querySelector<HTMLElement>("[aria-current='page']");
    if (!box || !on) return;
    const [b, o] = [box.getBoundingClientRect(), on.getBoundingClientRect()];
    if (o.top < b.top || o.bottom > b.bottom) box.scrollTop += o.top - b.top - (b.height - o.height) / 2;
  }, [path, collapsed]);
  const cta = groups.flatMap((g) => g.items).find((i) => i.href === "/shipments/new");
  return (
    <aside
      aria-label="Side menu"
      className={clsx(
        "fixed bottom-0 left-0 top-0 z-30 flex-col border-r border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300",
        collapsed ? "w-[68px]" : "w-60",
        className,
      )}
    >
      <nav ref={nav} className="flex-1 overflow-y-auto px-2.5 py-3">
        {cta && (
          <Link
            href={cta.href}
            prefetch
            title={collapsed ? cta.label : undefined}
            className={clsx(
              "mb-2 flex h-10 items-center gap-2.5 rounded-lg bg-brand px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600",
              collapsed && "justify-center px-0",
            )}
          >
            <cta.icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{cta.label}</span>}
          </Link>
        )}
        <button
          onClick={onSearch}
          title={collapsed ? "Search (Ctrl K)" : undefined}
          className={clsx(
            "mb-1 flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-500 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700",
            collapsed && "justify-center px-0",
          )}
        >
          <Search className="h-4 w-4 shrink-0" />
          {!collapsed && (
            <>
              <span className="truncate">Search...</span>
              <span className="kbd ml-auto hidden lg:inline">Ctrl K</span>
            </>
          )}
        </button>
        {groups.map((g) => {
          const isClosed = !collapsed && closed.includes(g.label);
          const items = g.items.filter((i) => i !== cta);
          if (!items.length) return null;
          return (
            <div key={g.label} className="mt-3">
              {collapsed ? (
                <div className="mx-2 mb-1.5 border-t border-slate-200 dark:border-slate-800" />
              ) : (
                <button
                  onClick={() => flip(g.label)}
                  className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-[13px] font-semibold text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900"
                  aria-expanded={!isClosed}
                >
                  <ChevronDown className={clsx("h-3.5 w-3.5 text-slate-400 transition", isClosed && "-rotate-90")} />
                  {g.label}
                </button>
              )}
              {!isClosed &&
                items.map((i) => {
                  const on = active(i.href);
                  return (
                    <Link
                      key={i.href}
                      href={i.href}
                      prefetch
                      title={collapsed ? i.label : undefined}
                      aria-current={on ? "page" : undefined}
                      className={clsx(
                        "mt-0.5 flex items-center gap-2.5 rounded-lg py-[7px] text-sm transition",
                        collapsed ? "justify-center px-0" : "pl-6 pr-2.5",
                        on
                          ? "bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white"
                          : "hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-900 dark:hover:text-white",
                      )}
                    >
                      <i.icon className={clsx("h-[17px] w-[17px] shrink-0", on ? "text-brand" : "text-slate-400")} />
                      {!collapsed && <span className="truncate">{i.label}</span>}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>
      {onToggle && (
        <button
          onClick={onToggle}
          className="flex h-11 shrink-0 items-center gap-2 border-t border-slate-200 px-4 text-xs text-slate-500 hover:text-slate-900 dark:border-slate-800 dark:hover:text-white"
          title={collapsed ? "Show full menu" : "Show icons only"}
        >
          {collapsed ? (
            <ChevronsRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft className="h-4 w-4" /> Icons only<span className="ml-auto truncate">{branding.name}</span>
            </>
          )}
        </button>
      )}
    </aside>
  );
}

function Logo() {
  const { branding } = useApp();
  return branding.logoUrl ? (
    <img src={branding.logoUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
  ) : (
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand font-bold text-white shadow-sm">
      {branding.name.slice(0, 1)}
    </div>
  );
}

// The top bar is dark in light mode AND in dark mode (like Fleetbase).
function Topbar({ onMenu, onToggle, onSearch }: { onMenu: () => void; onToggle: () => void; onSearch: () => void }) {
  const { user, branding, decoration } = useApp();
  const icon = "relative rounded-lg p-1.5 min-[400px]:p-2 text-slate-300 transition hover:bg-white/10 hover:text-white";
  return (
    <header className="flex h-14 items-center gap-1.5 max-[13rem]:gap-0 max-[13rem]:px-1.5 border-b border-white/10 bg-[var(--topbar,#111827)] px-3 text-slate-200 sm:px-4">
      {/* Only when the bar at the bottom is not there: a phone on its side, or a page with its own bar. */}
      <button onClick={onMenu} className={clsx(icon, "top-menu lg:hidden")} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>
      <Link href="/" className="flex min-w-0 items-center gap-2.5 overflow-hidden pr-1 max-[13rem]:hidden">
        <Logo />
        <span className="hidden truncate font-semibold text-white sm:block">{branding.name}</span>
      </Link>
      <button
        onClick={onToggle}
        className={clsx(icon, "ml-1 hidden lg:flex")}
        title="Make the menu small or big"
        aria-label="Make the menu small or big"
      >
        <PanelLeft className="h-5 w-5" />
      </button>
      {decoration?.bar}
      <div className="ml-auto flex shrink-0 items-center sm:gap-0.5">
        <button onClick={onSearch} className={icon} title="Search (Ctrl K)" aria-label="Search">
          <Search className="h-5 w-5" />
        </button>
        <ThemeSwitch className={icon} />
        <BellButton className={icon} />
        {user.branchName && (
          <span className="ml-1 hidden items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-200 md:flex">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-amber-400 text-xs font-bold text-amber-950">
              {user.branchName.slice(0, 1).toUpperCase()}
            </span>
            <span className="max-w-40 truncate">{user.branchName}</span>
          </span>
        )}
        <UserMenu />
      </div>
    </header>
  );
}

export function ThemeSwitch({ className }: { className?: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const flip = () => {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    localStorage.setItem("theme", d ? "dark" : "light");
  };
  return (
    <button
      onClick={flip}
      className={
        className ?? "rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      }
      title={dark ? "Light mode" : "Dark mode"}
      aria-label="Change light or dark"
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function BellButton({ className }: { className: string }) {
  const { data, mutate } = useSWR<Alerts>("/alerts?count=1", fetcher, { refreshInterval: 30_000 });
  const [open, setOpen] = useState(false);
  const unread = data?.unread ?? 0;
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={className}
        aria-label={unread ? `Alerts: ${unread > 99 ? "more than 99" : unread} not read` : "Alerts"}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute left-1/2 top-0 grid h-4 min-w-4 place-items-center ring-2 ring-[var(--topbar,#111827)] rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <AlertsPopover
          onClose={() => {
            setOpen(false);
            mutate();
          }}
        />
      )}
    </div>
  );
}

function AlertsPopover({ onClose }: { onClose: () => void }) {
  const { data, error, mutate } = useSWR<Extract<Alerts, { alerts: unknown }>>("/alerts", fetcher);
  const toast = useToast();
  const { when } = useApp();
  const router = useRouter();
  const canOpen = useCanOpen();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    setTimeout(() => document.addEventListener("click", h));
    return () => document.removeEventListener("click", h);
  }, [onClose]);
  useEsc(true, onClose, true);
  const open = async (a: { id: string; link?: string | null }) => {
    await api(`/alerts/${a.id}`, { method: "POST" }).catch(() => {});
    onClose();
    const link = a.link;
    // The page can be turned off, or not for this role: then the alert is only marked as read.
    if (link && canOpen(link)) leaveTo(() => router.push(link));
  };
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Alerts"
      className="card fixed inset-x-2 top-[calc(var(--head)+0.25rem)] z-50 text-slate-900 shadow-xl animate-pop-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[380px] dark:text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <span className="text-sm font-semibold">Alerts</span>
        <button
          className="-my-1 py-1.5 text-xs text-brand hover:underline"
          onClick={async () => {
            try {
              await api("/alerts", { method: "POST" });
              mutate();
            } catch (e) {
              toast.error(errorText(e));
            }
          }}
        >
          Mark all as read
        </button>
      </div>
      <div className="max-h-[min(24rem,calc(100dvh-var(--head)-7rem))] overflow-y-auto overscroll-contain">
        {!data && error ? (
          <div className="p-4 text-sm text-slate-500">
            {errorText(error)}{" "}
            <button onClick={() => void mutate()} className="font-medium text-brand hover:underline">
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className="p-4 text-sm text-slate-500">Loading...</div>
        ) : data.alerts.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">No alerts. All is good.</div>
        ) : (
          data.alerts.slice(0, 20).map((a) => (
            <button
              key={a.id}
              onClick={() => open(a)}
              className={clsx(
                "block w-full border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800",
                !a.read && "bg-brand-50/60 dark:bg-slate-800/60",
              )}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <span
                  className={clsx(
                    "h-2 w-2 shrink-0 rounded-full",
                    a.level === "danger" ? "bg-red-500" : a.level === "warn" ? "bg-amber-500" : "bg-blue-500",
                  )}
                />
                <span className="truncate">{a.title}</span>
              </div>
              {a.body && <div className="mt-0.5 line-clamp-2 pl-4 text-xs text-slate-500">{a.body}</div>}
              <div className="mt-0.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">{when(a.createdAt)}</div>
            </button>
          ))
        )}
      </div>
      <Link href="/alerts" onClick={onClose} className="block px-3 py-3 text-center text-xs text-brand hover:underline">
        See all alerts
      </Link>
    </div>
  );
}

function UserMenu() {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  const [emails, setEmails] = useState(false);
  const getsEmails = kindsFor(user).length > 0;
  useEsc(open, () => setOpen(false));
  const toast = useToast();
  const logout = async () => {
    const problem = await pressLogOut();
    if (problem) toast.error(problem);
  };
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="ml-1 flex items-center gap-2 rounded-lg p-1 text-slate-200 hover:bg-white/10"
        aria-expanded={open}
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-700 text-sm font-semibold text-white ring-2 ring-white/10">
          <span aria-hidden>{user.name.slice(0, 1).toUpperCase()}</span>
        </span>
        {/* People who talk to the computer say what they see, so the name of the button is the words on it. */}
        <span className="text-left text-xs leading-tight max-xl:sr-only">
          <span className="block font-medium text-white">{user.name}</span>
          <span className="text-slate-400">{user.roleName}</span>
        </span>
        <span className="sr-only">My account</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="card absolute right-0 top-12 z-50 w-60 p-1 text-slate-900 shadow-xl animate-pop-in dark:text-slate-100">
            <div className="px-3 py-2 text-xs">
              <div className="font-semibold">{user.name}</div>
              <div className="text-slate-500">
                {user.roleName} · {user.phone}
              </div>
            </div>
            <button
              onClick={() => {
                setPw(true);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <KeyRound className="h-4 w-4" /> Change my password
            </button>
            {getsEmails && (
              <button
                onClick={() => {
                  setEmails(true);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Mail className="h-4 w-4" /> My emails
              </button>
            )}
            <button
              onClick={logout}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        </>
      )}
      <ChangePassword open={pw} onClose={() => setPw(false)} />
      {emails && <MyEmails onClose={() => setEmails(false)} />}
    </div>
  );
}

function ChangePassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // A closed window forgets the passwords. Before, they were still in the boxes the next time.
  useEffect(() => {
    if (open) return;
    setCurrent("");
    setPassword("");
  }, [open]);
  const save = async () => {
    setBusy(true);
    try {
      await api("/auth/password", { body: { current, password } });
      toast.ok("Your password is changed.");
      onClose();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change my password"
      cancel
      footer={
        <Button loading={busy} onClick={save}>
          Save
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label="Password now">
          <Input
            data-field="current"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <Field label="New password" hint={PASSWORD_HINT}>
          <Input
            data-field="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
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
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);
  const { data, error, isLoading, mutate } = useSWR<ApiData<typeof SearchGet>>(
    open && deb.length >= 2 ? `/search?q=${encodeURIComponent(deb)}` : null,
    fetcher<ApiData<typeof SearchGet>>,
    { keepPreviousData: true },
  );
  const nav = useNav();
  const results = useMemo(() => {
    const out: { key: string; href: string; icon: ReactNode; title: string; sub: string; badge?: string }[] = [];
    // Pages this person can open (from the menu).
    const t = q.trim().toLowerCase();
    if (t)
      for (const g of nav)
        for (const i of g.items)
          if (i.label.toLowerCase().includes(t))
            out.push({
              key: "p" + i.href,
              href: i.href,
              icon: <i.icon className="h-4 w-4" />,
              title: i.label,
              sub: `Page · ${g.label}`,
            });
    const d = deb.length >= 2 ? data : undefined;
    for (const s of d?.shipments ?? [])
      out.push({
        key: "s" + s.id,
        href: `/shipments?open=${s.id}`,
        icon: <Package className="h-4 w-4" />,
        title: s.code,
        sub: `${s.sender} → ${s.receiver}`,
        badge: s.statusLabel,
      });
    for (const c of d?.customers ?? [])
      out.push({
        key: "c" + c.id,
        href: `/shipments?q=${encodeURIComponent(c.phone)}`,
        icon: <UserIcon className="h-4 w-4" />,
        title: c.name,
        sub: c.phone,
      });
    for (const u of d?.workers ?? [])
      out.push({
        key: "u" + u.id,
        href: `/workers?open=${u.id}`,
        icon: <UserCog className="h-4 w-4" />,
        title: u.name,
        sub: `Worker · ${u.phone}`,
      });
    return out;
  }, [data, deb, q, nav]);
  // The list is for the text in the box now, not for an older text that is still shown while the new search runs.
  const fresh = q.trim() === deb && !isLoading;
  const failed = fresh && !!error && deb.length >= 2;
  // Enter was pressed before the answer came (a scanner is fast): open the first result when it is here.
  const [enterWaiting, setEnterWaiting] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState(0);
  useEffect(() => setSel(0), [results.length]);
  const go = (href: string) => {
    onClose();
    leaveTo(() => router.push(href));
  };
  useEffect(() => {
    if (!enterWaiting || !fresh) return;
    setEnterWaiting(false);
    if (open && results[0]) go(results[0].href);
  }, [enterWaiting, fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    list.current?.querySelector("[data-picked]")?.scrollIntoView({ block: "nearest" });
  }, [sel]);
  useEsc(open, onClose, true);
  useStillPage(open);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-3 pt-[10vh] animate-fade-in"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal
        aria-label="Search"
        className="card w-full max-w-xl overflow-hidden shadow-2xl animate-pop-in"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            className="h-12 flex-1 bg-transparent text-sm outline-none"
            aria-label="Search"
            placeholder="Page, code (ADD-48213), phone or name"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0); // other words, other list: Enter opens the first one again
              setEnterWaiting(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, results.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              }
              if (e.key !== "Enter") return;
              if (!fresh) setEnterWaiting(true);
              else if (failed && !results.length)
                void mutate().then(() => setEnterWaiting(true)); // try again
              else if (results[sel]) go(results[sel].href);
            }}
          />
          <span className="kbd hidden sm:inline">Esc</span>
          <button onClick={onClose} className="-mr-1 rounded p-2 text-slate-500 sm:hidden" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div ref={list} className="max-h-[60vh] overflow-y-auto p-1">
          {!q.trim() ? (
            <p className="p-4 text-center text-sm text-slate-500">Find a page, an item code, a customer or a worker.</p>
          ) : results.length === 0 && q.trim().length < 2 ? (
            <p className="p-4 text-center text-sm text-slate-500">Type at least 2 letters or numbers.</p>
          ) : failed && results.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">
              {errorText(error)}{" "}
              <button onClick={() => void mutate()} className="font-medium text-brand hover:underline">
                Try again
              </button>
            </p>
          ) : results.length === 0 && !fresh ? (
            <p className="p-4 text-center text-sm text-slate-500">Searching...</p>
          ) : results.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">Nothing found.</p>
          ) : (
            results.map((r, i) => (
              <button
                key={r.key}
                data-picked={i === sel || undefined}
                onMouseEnter={() => setSel(i)}
                onClick={() => go(r.href)}
                className={clsx(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left",
                  i === sel && "bg-slate-100 dark:bg-slate-800",
                )}
              >
                <span className="text-slate-400">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                </span>
                {r.badge && <Badge>{r.badge}</Badge>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
