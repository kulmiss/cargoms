"use client";
import { useState } from "react";
import { Users, PackagePlus, Pencil } from "lucide-react";
import { api, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { ContactButtons } from "@/components/contact-buttons";
import { Button, LinkButton, Empty, Field, Input, Modal, PageHeader, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import type { ApiData } from "@/lib/api-types";
import type { GET as CustomersGet } from "@/app/api/v1/customers/route";

type Customer = ApiData<typeof CustomersGet>["customers"][number];

export default function CustomersPage() {
  const { can, date } = useApp();
  const [edit, setEdit] = useState<Customer | null>(null);
  // One page at a time from the server, so every customer can be reached with Next and Previous.
  const list = useServerTable<ApiData<typeof CustomersGet>>("customers", "/customers");
  const { data, mutate } = list;
  const tight = "whitespace-nowrap max-sm:px-2"; // phones: the three buttons fit on one line
  const buttons = (c: Customer) => (
    <div className="-mx-2 flex gap-1 max-[340px]:flex-wrap sm:-mx-3 sm:flex-wrap @min-[920px]:mx-0 @min-[920px]:flex-nowrap @min-[920px]:justify-end">
      {/* Speed: no prefetch. Else each row asks the server for a page that mostly nobody opens. */}
      <LinkButton
        href={`/shipments?q=${encodeURIComponent(c.phone)}`}
        prefetch={false}
        size="sm"
        variant="ghost"
        className={tight}
      >
        Shipments
      </LinkButton>
      {can("shipments.create") && (
        <LinkButton
          href={`/shipments/new?phone=${encodeURIComponent(c.phone)}`}
          prefetch={false}
          size="sm"
          variant="ghost"
          icon={<PackagePlus className="h-3.5 w-3.5 max-sm:hidden" />}
          className={tight}
          aria-label={`New shipment from ${c.name}`}
        >
          New shipment
        </LinkButton>
      )}
      {can("customers.edit") && (
        <Button
          size="sm"
          variant="ghost"
          className={tight}
          icon={<Pencil className="h-3.5 w-3.5 max-sm:hidden" />}
          onClick={() => setEdit(c)}
        >
          Change name
        </Button>
      )}
    </div>
  );
  return (
    <div>
      <PageHeader
        title="Customers"
        sub="Saved senders and receivers. Typing a phone at the counter fills in the name."
      />
      <DataTable
        id="customers"
        rows={data?.customers}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Search by phone or name" }}
        empty={<Empty icon={<Users className="h-8 w-8" />} title="No customers found" />}
        short={(c) => ({
          line: c.phone,
          note: `${c._count.sent} sent · ${c._count.received} received`,
          right: <ContactButtons small name={c.name} phone={c.phone} />,
          below: <div className="-mb-1 mt-1">{buttons(c)}</div>,
        })}
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: true,
            render: (c) => (
              <span className="inline-flex flex-wrap items-center gap-1.5 font-medium">
                <span className="min-w-0 [overflow-wrap:anywhere]">{c.name}</span>
                {data?.loyaltyOn && (
                  <LoyaltyBadge count={c.loyalty.count} color={c.loyalty.color} level={c.loyalty.level} />
                )}
                {data?.loyaltyOn && c.loyalty.ready && (
                  <LoyaltyBadge count={c.loyalty.count} ready percent={c.loyalty.percent} />
                )}
              </span>
            ),
          },
          { key: "phone", label: "Phone", sort: true, render: (c) => c.phone },
          { key: "sent", label: "Sent", render: (c) => c._count.sent },
          { key: "received", label: "Received", render: (c) => c._count.received },
          // "Sent" counts every item (also cancelled ones). Loyalty counts only what earns rewards: not cancelled, saved while loyalty was on.
          // While loyalty is on, the badge by the name already shows the count, so this column is hidden at first ("Columns" can show it).
          {
            key: "loyalty",
            label: "Loyalty count",
            sort: true,
            hidden: !!data?.loyaltyOn,
            render: (c) =>
              c.loyalty.count ? (
                <span title="Shipments that count for loyalty. Cancelled shipments, and shipments saved while loyalty was off, do not count.">
                  {c.loyalty.count} counted{c.loyalty.level ? ` · ${c.loyalty.level}` : ""}
                </span>
              ) : (
                <span className="text-slate-400">—</span>
              ),
          },
          { key: "since", label: "Since", sort: true, render: (c) => date(c.createdAt) },
          {
            key: "act",
            label: "",
            className: "text-right",
            wide: true,
            render: buttons,
          },
        ]}
      />
      {edit && (
        <EditName
          c={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            mutate();
          }}
        />
      )}
    </div>
  );
}

function EditName({ c, onClose, onSaved }: { c: Customer; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(c.name);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title="Change customer name"
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/customers/${c.id}`, { method: "PATCH", body: { name } });
              toast.ok("Saved.");
              onSaved();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      }
    >
      <Field label={c.phone}>
        <Input data-field="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
