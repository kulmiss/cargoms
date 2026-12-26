"use client";
import { AddFirst } from "@/components/add-first";
import { Alert, PageHeader, Skeleton } from "@/components/ui";
import { useNewShipment } from "@/modules/shipments/new/use-new-shipment";
import { Saved } from "@/modules/shipments/new/saved";
import { WhereTo, SenderPart, ReceiverPart } from "@/modules/shipments/new/people";
import { BoxesPart, SuppliesPart } from "@/modules/shipments/new/boxes";
import { PaymentPart, Summary } from "@/modules/shipments/new/money";

export default function NewShipmentForm() {
  const form = useNewShipment();
  const { user, on, fd, wrong, setWrong, supplies, origin, cities, done, guard } = form;

  if (!fd) return <Skeleton rows={8} />;
  if (!user.branchId && !user.allBranches)
    return <Alert kind="warn">You do not have a branch yet. Ask your manager to give you one.</Alert>;
  if (!fd.categories.length)
    return (
      <AddFirst
        text="There are no categories and prices yet. They are needed for a new shipment."
        link="Open Prices"
        href="/prices"
      />
    );
  if (!cities.length)
    return (
      <AddFirst
        text={
          fd.branches.length
            ? "There is only one city with a branch. Items go to another city, so add a branch there first."
            : "There is no branch yet. Add one branch to send from, and one in another city to pick up."
        }
        link="Open Branches"
        href="/places"
      />
    );
  if (done) return <Saved f={form} done={done} />;

  const f = { ...form, fd };
  return (
    <div {...guard.watch} onChange={() => wrong && setWrong(null)}>
      {guard.dialog}
      <PageHeader
        title="New shipment"
        subOnPhone
        sub={origin ? `From ${origin.name}, ${origin.city.name}` : undefined}
        actions={
          on("shortcuts") && (
            <span className="hidden text-xs text-slate-500 lg:inline">
              <span className="kbd">Alt A</span> add box · <span className="kbd">Ctrl Enter</span> save
            </span>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <WhereTo f={f} />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SenderPart f={f} />
            <ReceiverPart f={f} />
          </div>

          <BoxesPart f={f} />

          {supplies && supplies.length > 0 && <SuppliesPart f={f} supplies={supplies} />}

          <PaymentPart f={f} />
        </div>

        {/* Live summary */}
        <Summary f={f} />
      </div>
    </div>
  );
}
