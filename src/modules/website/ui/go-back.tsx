"use client";
import { useState } from "react";
import { errorText } from "@/lib/client";
import { Button, Confirm, useToast } from "@/components/ui";

type To = "last" | "live" | "first";

const WAYS: Record<To, { button: string; help: string; title: string; text: string; yes: string; done: string }> = {
  live: {
    button: "Throw away my changes",
    help: "The boxes show again what customers see now.",
    title: "Throw away your changes?",
    text: "All changes that you did not publish are lost. Customers see no difference.",
    yes: "Throw away",
    done: "Your changes are gone.",
  },
  last: {
    button: "Go back to the last version",
    help: "For a mistake that you published. Customers see the version before this one, at once.",
    title: "Go back to the last version?",
    text: "Customers see the last version at once. Changes that you did not publish are lost. Do you want the newer version again? Press the same button again.",
    yes: "Go back",
    done: "Done. Customers see the last version now.",
  },
  first: {
    button: "Start again with the first design",
    help: "The first colors, texts and parts. Customers see it only after you press Publish.",
    title: "Start again with the first design?",
    text: "Your colors, texts, pictures and own parts are gone from the boxes. Customers see it only after you press Publish.",
    yes: "Start again",
    done: "This is the first design. Press Publish to show it to customers.",
  },
};

export function GoBack({
  changed,
  canGoBack,
  go,
}: {
  changed: boolean;
  canGoBack: boolean;
  go: (to: To) => Promise<void>;
}) {
  const [ask, setAsk] = useState<To | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const can: Record<To, boolean> = { live: changed, last: canGoBack, first: true };
  const onYes = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      await go(ask);
      toast.ok(WAYS[ask].done);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };
  return (
    <>
      {(Object.keys(WAYS) as To[]).map((to) => (
        <div key={to}>
          <Button variant="secondary" disabled={!can[to]} onClick={() => setAsk(to)}>
            {WAYS[to].button}
          </Button>
          <p className="mt-1 text-xs text-slate-500">{WAYS[to].help}</p>
        </div>
      ))}
      <Confirm
        open={!!ask}
        title={ask ? WAYS[ask].title : ""}
        text={ask && WAYS[ask].text}
        yes={ask ? WAYS[ask].yes : ""}
        loading={busy}
        onNo={() => setAsk(null)}
        onYes={onYes}
      />
    </>
  );
}
