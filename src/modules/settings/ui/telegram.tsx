"use client";
// Settings, tab Telegram.
import { useState } from "react";
import useSWR from "swr";
import { Eye, EyeOff, X } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { Alert, Badge, Button, Field, Input, Modal, Select, Skeleton, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as SettingsTelegramGet } from "@/app/api/v1/settings/telegram/route";
import type { POST as TelegramChatsPost } from "@/app/api/v1/settings/telegram/chats/route";

// Telegram: the bot that sends alerts and backups to the owner's phone. Only the super admin sees this part.
export function TelegramBot({ onSaved }: { onSaved: () => void }) {
  const { data, mutate } = useSWR<ApiData<typeof SettingsTelegramGet>>("/settings/telegram", fetcher);
  if (!data) return <Skeleton />;
  return (
    <TelegramForm
      d={data}
      onSaved={(now) => {
        onSaved();
        void mutate(now, { revalidate: false });
      }}
    />
  );
}

function TelegramForm({
  d,
  onSaved,
}: {
  d: ApiData<typeof SettingsTelegramGet>;
  onSaved: (now: ApiData<typeof SettingsTelegramGet>) => void;
}) {
  const toast = useToast();
  const [token, setToken] = useState(""); // the saved token is never sent to the browser: empty = keep it
  const [chats, setChats] = useState<string[]>(d.chats);
  const [backupChat, setBackupChat] = useState(d.backupChat);
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<ApiData<typeof TelegramChatsPost>["chats"] | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "find" | "test" | "remove">("");
  const [asking, setAsking] = useState(false);
  const nameOf = (id: string) => found?.find((c) => c.id === id)?.name;
  const people = chats.filter((c) => !c.startsWith("-"));
  const add = (id: string) => {
    const v = id.trim();
    if (v && !chats.includes(v)) setChats([...chats, v]);
  };
  const run = async (what: typeof busy, job: () => Promise<void>) => {
    setBusy(what);
    try {
      await job();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  };
  const save = () =>
    run("save", async () => {
      // A number that was typed, but "Add" was not pressed, is saved too.
      const all = typed.trim() && !chats.includes(typed.trim()) ? [...chats, typed.trim()] : chats;
      const now = await api<ApiData<typeof SettingsTelegramGet>>("/settings/telegram", {
        method: "PUT",
        body: { token, chats: all, backupChat: all.includes(backupChat) ? backupChat : "" },
      });
      setToken(""); // the token is saved: do not keep it on the screen
      setTyped("");
      setChats(now.chats);
      setBackupChat(now.backupChat);
      toast.ok("Saved.");
      onSaved(now);
    });
  const find = () =>
    run("find", async () => {
      setFound((await api<ApiData<typeof TelegramChatsPost>>("/settings/telegram/chats", { body: { token } })).chats);
    });
  const test = () =>
    run("test", async () => {
      await api("/watchdog/test-alert", { method: "POST" });
      toast.ok("Test alert sent. Look at Telegram on your phone.");
    });
  const remove = () =>
    run("remove", async () => {
      const now = await api<ApiData<typeof SettingsTelegramGet>>("/settings/telegram", { method: "DELETE" });
      setAsking(false);
      setToken("");
      setTyped("");
      setFound(null);
      setChats(now.chats);
      setBackupChat(now.backupChat);
      toast.ok("Removed.");
      onSaved(now);
    });
  return (
    <div className="max-w-2xl space-y-4">
      <div className="card space-y-4 p-5">
        <p className="text-sm text-slate-500">
          Telegram is a free chat app. A bot (a small helper account) sends alerts and backups to your phone. Only the
          super admin can see this page.
        </p>
        {!d.canSave && (
          <Alert kind="warn">
            You cannot save yet. The server needs a secret called SETTINGS_KEY (16 letters or more). It locks the token,
            so nobody can read it from the database. With Docker, update and start the system again: it makes the key by
            itself. Without Docker, add SETTINGS_KEY to the .env file and start again.
          </Alert>
        )}
        {d.tokenUnreadable && (
          <Alert kind="danger">
            The saved token cannot be opened. SETTINGS_KEY in the .env file was changed or removed. Please type the bot
            token again and save.
          </Alert>
        )}
        {d.source === "env" && (
          <Alert>Now the bot comes from the .env file. When you save here, this page is used instead.</Alert>
        )}
        {d.source === "none" && <Alert kind="warn">Telegram is not set up yet. No alerts go to your phone.</Alert>}
        <div className="space-y-2">
          <h2 className="font-medium">1. Make your bot</h2>
          <p className="text-sm text-slate-500">
            In Telegram, open @BotFather and send /newbot. Choose a name. You get a token (a long secret key). Copy it
            here.
          </p>
          <Field
            label="Bot token"
            hint={
              d.hasToken
                ? "A token is saved. It is never shown again. Leave this empty to keep it, or type a new one."
                : "Secret. It is locked (encrypted) when saved."
            }
          >
            <div className="flex gap-2">
              <Input
                data-field="token"
                type={show ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                placeholder={d.hasToken ? "Saved (hidden)" : "7123456789:AAH..."}
              />
              <Button
                variant="secondary"
                type="button"
                aria-label={show ? "Hide the token" : "Show the token"}
                icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                onClick={() => setShow(!show)}
              />
            </div>
          </Field>
        </div>
        <div className="space-y-3">
          <h2 className="font-medium">2. Who gets the messages?</h2>
          <p className="text-sm text-slate-500">
            Each person opens your new bot in Telegram, presses Start and sends hi. Then press the button here and pick
            the names. Pick only people you know: anyone can write to a bot.
          </p>
          <Button variant="secondary" loading={busy === "find"} disabled={!token.trim() && !d.hasToken} onClick={find}>
            Find who wrote to the bot
          </Button>
          {found && !found.length && (
            <Alert kind="warn">
              Nobody wrote to the bot in the last 24 hours. Open your bot in Telegram, press Start and send hi. Then try
              again.
            </Alert>
          )}
          {!!found?.length && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {found.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="text-sm text-slate-500">
                      {c.group ? "Group" : "Person"} · {c.id}
                    </div>
                  </div>
                  {chats.includes(c.id) ? (
                    <Badge color="green">Added</Badge>
                  ) : (
                    <Button data-change variant="secondary" aria-label={`Add ${c.name}`} onClick={() => add(c.id)}>
                      Add
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Field label="Or type a chat number" hint="Only digits, like 123456789. A group starts with a minus.">
            <div className="flex gap-2">
              <Input
                data-field="chats"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                placeholder="123456789"
              />
              <Button
                data-change
                variant="secondary"
                disabled={!typed.trim()}
                className="shrink-0 whitespace-nowrap"
                onClick={() => {
                  add(typed);
                  setTyped("");
                }}
              >
                Add number
              </Button>
            </div>
          </Field>
          <div>
            <div className="text-sm font-medium">These get the messages</div>
            {!chats.length && <p className="text-sm text-slate-500">Nobody yet.</p>}
            <ul className="mt-2 flex flex-wrap gap-2">
              {chats.map((c) => (
                <li
                  key={c}
                  className="flex items-center gap-1 rounded-full border border-slate-200 py-1 pl-3 pr-1 text-sm dark:border-slate-700"
                >
                  {nameOf(c) ? `${nameOf(c)} (${c})` : c}
                  <button
                    type="button"
                    data-change
                    aria-label={`Remove ${nameOf(c) ?? c}`}
                    className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                    onClick={() => setChats(chats.filter((x) => x !== c))}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {!!people.length && (
            <Field
              label="Who gets the backup file?"
              hint="Only one person. The file is locked with your backup password."
            >
              <Select
                value={people.includes(backupChat) ? backupChat : ""}
                onChange={(e) => setBackupChat(e.target.value)}
              >
                <option value="">The first person ({nameOf(people[0]) ?? people[0]})</option>
                {people.map((c) => (
                  <option key={c} value={c}>
                    {nameOf(c) ? `${nameOf(c)} (${c})` : c}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {d.source === "settings" && (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Remove Telegram
            </Button>
          )}
          <Button loading={busy === "save"} onClick={save}>
            Save Telegram
          </Button>
        </div>
      </div>
      <div data-now className="card space-y-3 p-5">
        <h2 className="font-medium">3. Test it</h2>
        <p className="text-sm text-slate-500">
          Save first. Then press the button and look at Telegram on your phone. Choose which messages you want in the
          Rules tab.
        </p>
        <Button variant="secondary" loading={busy === "test"} disabled={!d.ready} onClick={test}>
          Send a test alert
        </Button>
      </div>
      <Modal open={asking} onClose={() => setAsking(false)} title="Remove Telegram?">
        <p className="text-sm">
          The token and the numbers saved here are deleted. No more alerts go to your phone, unless the .env file has a
          bot too.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button variant="danger" loading={busy === "remove"} onClick={remove}>
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  );
}
