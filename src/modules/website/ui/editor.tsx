"use client";
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, Plus, Trash2 } from "lucide-react";
import { errorText } from "@/lib/client";
import { Alert, Badge, Button, Confirm, LinkButton, PageHeader, Toggle, useToast } from "@/components/ui";
import { ImagePick } from "@/modules/settings/ui/image-pick";
import { PARTS, partName, partOrder, WEBSITE_LIMITS, type PartKey } from "@/lib/website";
import { Colors } from "./colors";
import { GoBack } from "./go-back";
import { OwnBoxes, PartTexts, QuestionList, ReviewList } from "./part-texts";
import { Preview } from "./preview";
import { useDraft, type Website } from "./use-draft";

const isFixed = (key: string): key is PartKey => Object.hasOwn(PARTS, key);

/** A new own part, or "What people say" with no words yet, is not on the page. */
const hasText = (key: string, site: Website["draft"]) => {
  if (key === "reviews") return site.reviews.some((r) => r.text.trim());
  const own = site.own.find((o) => o.id === key);
  return !own || !!(own.title.trim() || own.text.trim() || own.image);
};

export function WebsiteEditor({ start }: { start: Website }) {
  const { site, change, changed, canGoBack, saving, problem, saves, save, publish, goBack } = useDraft(start);
  const [open, setOpen] = useState<string | null>("colors");
  /** Small screens have no room for both: the boxes or the preview. */
  const [look, setLook] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The own part that the person wants to remove. */
  const [remove, setRemove] = useState<string | null>(null);
  const order = partOrder(site);
  const toast = useToast();

  // Pressed in the preview: open that part, and bring it on the screen.
  const show = useCallback((part: string) => {
    setOpen(part);
    setLook(false);
    requestAnimationFrame(() => document.getElementById(`part-${part}`)?.scrollIntoView({ block: "start" }));
  }, []);
  const move = (key: string, step: 1 | -1) => {
    const next = order.filter((p) => p !== key);
    next.splice(order.indexOf(key) + step, 0, key);
    change({ order: next });
    // The box is at a new place now. Keep it on the screen, and keep the cursor on the button.
    requestAnimationFrame(() => {
      document.getElementById(`part-${key}`)?.scrollIntoView({ block: "nearest" });
      document.getElementById(`${step > 0 ? "down" : "up"}-${key}`)?.focus({ preventScroll: true });
    });
  };
  const add = () => {
    const id = `own-${Date.now().toString(36)}`;
    change({ own: [...site.own, { id, title: "", text: "", image: "" }] });
    show(id);
  };
  const onPublish = async () => {
    setBusy(true);
    try {
      if (await publish()) toast.ok("Published. Customers see the new page now.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const box = (key: string, name: string, children: ReactNode) => (
    <section key={key} id={`part-${key}`} className="card scroll-mt-32 overflow-hidden">
      <h2>
        <button
          type="button"
          aria-expanded={open === key}
          onClick={() => setOpen(open === key ? null : key)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {site.hidden.includes(key) && <Badge>Hidden</Badge>}
          <ChevronDown className={clsx("h-5 w-5 shrink-0 text-slate-400 transition", open === key && "rotate-180")} />
        </button>
      </h2>
      {open === key && <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-800">{children}</div>}
    </section>
  );

  return (
    <div>
      <Confirm
        open={!!remove}
        title="Remove this part?"
        text="Its title, text and picture are gone from the page. To only take it away for some time, turn off 'Customers see this part'."
        yes="Remove it"
        danger
        onNo={() => setRemove(null)}
        onYes={() => {
          change({ own: site.own.filter((o) => o.id !== remove) });
          setRemove(null);
        }}
      />
      <PageHeader
        title="Landing page"
        sub="Change the page that customers see first. They see your changes only after you press Publish."
      />
      {/* Stays on the screen: the parts are a long list, and before you had to go all the way up to press Publish. */}
      <div className="sticky top-[var(--head)] z-20 -mx-1 mb-4 flex items-center gap-2 bg-slate-100 px-1 py-2 dark:bg-slate-950">
        <p role="status" className="mr-auto min-w-0 text-sm text-slate-500">
          {problem
            ? "Not saved"
            : saving
              ? "Saving..."
              : changed
                ? "Saved. Customers do not see it yet."
                : "Customers see this page now."}
        </p>
        <LinkButton
          href="/welcome"
          target="_blank"
          file
          variant="secondary"
          className="shrink-0"
          icon={<ExternalLink className="h-4 w-4" />}
        >
          <span className="max-sm:sr-only">Open the website</span>
        </LinkButton>
        <Button className="shrink-0" loading={busy} disabled={!!problem || (!changed && !saving)} onClick={onPublish}>
          Publish
        </Button>
      </div>
      {problem && (
        <Alert kind="danger" className="mb-4">
          Your last change is not saved. {problem}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void save()}>
            Try again
          </button>
        </Alert>
      )}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-200 p-1 xl:hidden dark:bg-slate-800">
        {[
          { label: "Change", on: !look, press: () => setLook(false) },
          { label: "Preview", on: look, press: () => setLook(true) },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            aria-pressed={b.on}
            onClick={b.press}
            className={clsx("h-10 rounded-md text-sm font-medium", b.on && "bg-white shadow-sm dark:bg-slate-950")}
          >
            {b.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <div className={clsx("space-y-3", look && "max-xl:hidden")}>
          {box("colors", "Colors", <Colors site={site} change={change} />)}
          {["top", ...order].map((key) =>
            box(
              key,
              partName(key, site.own),
              <>
                {key !== "top" && (
                  <PartButtons
                    id={key}
                    first={key === order[0]}
                    last={key === order.at(-1)}
                    shows={!site.hidden.includes(key)}
                    onShow={(on) =>
                      change({ hidden: on ? site.hidden.filter((p) => p !== key) : [...site.hidden, key] })
                    }
                    onMove={(step) => move(key, step)}
                    onRemove={isFixed(key) ? undefined : () => setRemove(key)}
                  />
                )}
                {key === "top" && (
                  <ImagePick
                    label="Big picture"
                    value={site.topImage}
                    onChange={(topImage) => change({ topImage })}
                    hint="With no picture, customers see the drawing of the plane."
                  />
                )}
                {isFixed(key) ? (
                  <PartTexts part={key} site={site} change={change} />
                ) : (
                  <OwnBoxes id={key} site={site} change={change} />
                )}
                {key === "help" && <QuestionList site={site} change={change} />}
                {key === "reviews" && <ReviewList site={site} change={change} />}
              </>,
            ),
          )}
          {site.own.length < WEBSITE_LIMITS.own ? (
            <Button variant="secondary" className="w-full" icon={<Plus className="h-4 w-4" />} onClick={add}>
              Add your own part
            </Button>
          ) : (
            <p className="px-1 text-sm text-slate-500">
              You can add {WEBSITE_LIMITS.own} own parts, not more. Remove one to add another.
            </p>
          )}
          {box(
            "back",
            "Go back",
            <GoBack changed={changed || saving || !!problem} canGoBack={canGoBack} go={goBack} />,
          )}
          <p className="px-1 text-sm text-slate-500">
            The name, the logo and the slogan are in{" "}
            <Link href="/settings" className="text-brand hover:underline">
              Settings
            </Link>
            . The cities come from{" "}
            <Link href="/places" className="text-brand hover:underline">
              Branches
            </Link>
            .
          </p>
        </div>
        <div
          className={clsx(
            "h-[calc(100dvh-13rem)] min-h-96 xl:sticky xl:top-[calc(var(--head)+4rem)]",
            !look && "max-xl:hidden",
          )}
        >
          <Preview
            part={open}
            places={order.filter((p) => !site.hidden.includes(p) && hasText(p, site)).join()}
            saves={saves}
            onPress={show}
          />
        </div>
      </div>
    </div>
  );
}

/** Show or hide, move up or down, and (for an own part) remove. */
function PartButtons({
  id,
  first,
  last,
  shows,
  onShow,
  onMove,
  onRemove,
}: {
  id: string;
  first: boolean;
  last: boolean;
  shows: boolean;
  onShow: (on: boolean) => void;
  onMove: (step: 1 | -1) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div className="flex items-center justify-between gap-3 text-sm font-medium">
        Customers see this part
        <Toggle label="Customers see this part" checked={shows} onChange={onShow} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          id={`up-${id}`}
          variant="secondary"
          size="sm"
          disabled={first}
          icon={<ArrowUp className="h-4 w-4" />}
          onClick={() => onMove(-1)}
        >
          Move up
        </Button>
        <Button
          id={`down-${id}`}
          variant="secondary"
          size="sm"
          disabled={last}
          icon={<ArrowDown className="h-4 w-4" />}
          onClick={() => onMove(1)}
        >
          Move down
        </Button>
        {onRemove && (
          <Button variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={onRemove}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
