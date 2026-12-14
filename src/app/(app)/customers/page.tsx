"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Users, Pencil } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Button, DataList, Empty, Field, Input, Modal, PageHeader, Skeleton, SearchBox, useToast } from "@/components/ui";

export default function CustomersPage() {
  const { can, date } = useApp();
  const [q, setQ] = useState("");
  const [deb, setDeb] = useState("");
  const [edit, setEdit] = useState<any>(null);
  useEffect(() => { const t = setTimeout(() => setDeb(q), 200); return () => clearTimeout(t); }, [q]);
  const { data, mutate } = useSWR(`/customers?q=${encodeURIComponent(deb)}`, fetcher, { keepPreviousData: true });
  return (
    <div>
      <PageHeader title="Customers" sub="Saved senders and receivers. Typing a phone at the counter fills in the name." />
      <div className="card">
        <div className="border-b border-slate-200 p-3 dark:border-slate-800"><SearchBox value={q} onChange={setQ} placeholder="Search by phone or name" className="w-full sm:w-80" /></div>
        {!data ? <Skeleton /> : (
          <DataList rows={data.customers} empty={<Empty icon={<Users className="h-8 w-8" />} title="No customers found" />} columns={[
            { key: "name", label: "Name", mobile: "title", render: (c: any) => <span className="font-medium">{c.name}</span> },
            { key: "phone", label: "Phone", render: (c: any) => c.phone },
            { key: "sent", label: "Sent", render: (c: any) => c._count.sent },
            { key: "received", label: "Received", render: (c: any) => c._count.received },
            { key: "since", label: "Since", render: (c: any) => date(c.createdAt) },
            { key: "act", label: "", className: "text-right", render: (c: any) => (
              <div className="flex justify-end gap-1">
                <Link href={`/shipments?q=${encodeURIComponent(c.phone)}`}><Button size="sm" variant="ghost">Shipments</Button></Link>
                {can("customers.edit") && <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEdit(c)}>Name</Button>}
              </div>
            ) },
          ]} />
        )}
      </div>
      {edit && <EditName c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); mutate(); }} />}
    </div>
  );
}

function EditName({ c, onClose, onSaved }: { c: any; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(c.name);
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title="Change customer name" footer={<Button onClick={async () => { try { await api(`/customers/${c.id}`, { method: "PATCH", body: { name } }); toast.ok("Saved."); onSaved(); } catch (e: any) { toast.error(e.message); } }}>Save</Button>}>
      <Field label={c.phone}><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
    </Modal>
  );
}
