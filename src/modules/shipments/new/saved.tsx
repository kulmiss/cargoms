"use client";
import Link from "next/link";
import { Printer, PackagePlus, CheckCircle2 } from "lucide-react";
import { Alert, Button, LinkButton } from "@/components/ui";
import { PrintAll } from "@/modules/shipments/print-all";
import type { NewShipment } from "@/modules/shipments/new/use-new-shipment";

/** After the save: the code, and the buttons to print. */
export function Saved({ f, done }: { f: NewShipment; done: NonNullable<NewShipment["done"]> }) {
  const { on, reset } = f;
  return (
    <div className="mx-auto max-w-lg py-6 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
      <h1 className="mt-3 text-xl font-semibold">Shipment saved</h1>
      <div className="mt-2 font-mono text-4xl font-bold tracking-wider text-brand">{done.code}</div>
      <p className="mt-1 text-sm text-slate-500">Give the receipt to the sender. Put one sticker on each box.</p>
      {done.warnings.length > 0 && (
        <Alert kind="warn" className="mt-4 text-left">
          {done.warnings.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </Alert>
      )}
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {on("printing") && (
          <>
            <PrintAll id={done.id} auto={done.print} className="w-full sm:col-span-2" />
            <LinkButton
              file
              href={`/print/${done.id}?doc=receipt`}
              target="_blank"
              rel="noreferrer"
              size="lg"
              variant="secondary"
              className="w-full"
              icon={<Printer className="h-5 w-5" />}
            >
              Print receipt
            </LinkButton>
            <LinkButton
              file
              href={`/print/${done.id}?doc=stickers`}
              target="_blank"
              rel="noreferrer"
              size="lg"
              variant="secondary"
              className="w-full"
              icon={<Printer className="h-5 w-5" />}
            >
              Print stickers
            </LinkButton>
          </>
        )}
        <Button
          size="lg"
          variant="secondary"
          className="w-full sm:col-span-2"
          icon={<PackagePlus className="h-5 w-5" />}
          onClick={reset}
        >
          New shipment {on("shortcuts") && <span className="kbd ml-1 hidden lg:inline">Ctrl Enter</span>}
        </Button>
        <Link href={`/shipments?open=${done.id}`} className="text-sm text-brand hover:underline sm:col-span-2">
          Open this shipment
        </Link>
      </div>
    </div>
  );
}
