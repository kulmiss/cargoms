"use client";
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ChevronDown, ExternalLink } from "lucide-react";
import { errorText } from "@/lib/client";
import { Alert, Button, LinkButton, PageHeader, useToast } from "@/components/ui";
import { ImagePick } from "@/modules/settings/ui/image-pick";
import { PARTS, type PartKey } from "@/lib/website";
import { Colors } from "./colors";
import { PartTexts, QuestionList, ReviewList } from "./part-texts";
import { Preview } from "./preview";
import { useDraft, type Website } from "./use-draft";

type Open = PartKey | "colors" | null;
const isPart = (o: string | null): o is PartKey => !!o && Object.hasOwn(PARTS, o);

export function WebsiteEditor({ start }: { start: Website }) {
  const { site, change, changed, saving, problem, saves, save, publish } = useDraft(start);
  const [open, setOpen] = useState<Open>("colors");
  /** Small screens have no room for both: the boxes or the preview. */
  const [look, setLook] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // Pressed in the preview: open that part, and bring it on the screen.
  const onPress = useCallback((part: string) => {
    if (!isPart(part)) return;
    setOpen(part);
    setLook(false);
    requestAnimationFrame(() => document.getElementById(`part-${part}`)?.scrollIntoView({ block: "start" }));
  }, []);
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
  const box = (key: PartKey | "colors", name: string, children: ReactNode) => (
    <section key={key} id={`part-${key}`} className="card scroll-mt-20 overflow-hidden">
      <h2>
        <button
          type="button"
          aria-expanded={open === key}
          onClick={() => setOpen(open === key ? null : key)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          {name}
          <ChevronDown className={clsx("h-5 w-5 shrink-0 text-slate-400 transition", open === key && "rotate-180")} />
        </button>
      </h2>
      {open === key && <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-800">{children}</div>}
    </section>
  );

  return (
    <div>
      <PageHeader
        title="Landing page"
        sub="Change the page that customers see first. They see your changes only after you press Publish."
        actions={
          <>
            <p role="status" className="text-sm text-slate-500">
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
              icon={<ExternalLink className="h-4 w-4" />}
            >
              Open the website
            </LinkButton>
            <Button loading={busy} disabled={!!problem || (!changed && !saving)} onClick={onPublish}>
              Publish
            </Button>
          </>
        }
      />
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
      <div className="grid items-start gap-4 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <div className={clsx("space-y-3", look && "max-xl:hidden")}>
          {box("colors", "Colors", <Colors site={site} change={change} />)}
          {(Object.keys(PARTS) as PartKey[]).map((key) =>
            box(
              key,
              PARTS[key].name,
              <>
                {key === "top" && (
                  <ImagePick
                    label="Big picture"
                    value={site.topImage}
                    onChange={(topImage) => change({ topImage })}
                    hint="With no picture, customers see the drawing of the plane."
                  />
                )}
                <PartTexts part={key} site={site} change={change} />
                {key === "help" && <QuestionList site={site} change={change} />}
                {key === "reviews" && <ReviewList site={site} change={change} />}
              </>,
            ),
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
        <div className={clsx("h-[calc(100dvh-13rem)] min-h-96 xl:sticky xl:top-19", !look && "max-xl:hidden")}>
          <Preview part={isPart(open) ? open : null} saves={saves} onPress={onPress} />
        </div>
      </div>
    </div>
  );
}
