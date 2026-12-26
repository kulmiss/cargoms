"use client";
// Settings, tab Payment types.
import { useState } from "react";
import useSWR from "swr";
import { Plus } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { Badge, Button, Field, Input, Modal, Select, Toggle, useToast, Checkbox } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as CountriesGet } from "@/app/api/v1/countries/route";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";

export function PaymentTypes() {
  const { data, mutate } = useSWR<ApiData<typeof PaymentTypesGet>>("/payment-types", fetcher);
  const { data: c } = useSWR<ApiData<typeof CountriesGet>>("/countries", fetcher);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", kind: "MOBILE", countryId: "", needsPhoto: true });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const patch = async (id: string, body: { needsPhoto?: boolean; active?: boolean }) => {
    try {
      await api(`/payment-types/${id}`, { method: "PATCH", body });
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        Ways customers can pay. Mobile money and bank need a photo of the proof.
      </p>
      <DataTable
        id="payment-types"
        rows={data?.types}
        search={{ placeholder: "Search payment types" }}
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Add
          </Button>
        }
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: (t) => t.name,
            text: (t) => `${t.name} ${t.country?.name ?? ""}`,
            render: (t) => t.name,
          },
          {
            key: "kind",
            label: "Type",
            sort: (t) => t.kind,
            render: (t) => (
              <Badge color={t.kind === "CASH" ? "green" : t.kind === "MOBILE" ? "blue" : "purple"}>
                {t.kind === "CASH" ? "Cash" : t.kind === "MOBILE" ? "Mobile money" : "Bank transfer"}
              </Badge>
            ),
          },
          { key: "country", label: "Country", render: (t) => t.country?.name ?? "All countries" },
          {
            key: "photo",
            label: "Needs photo",
            render: (t) => (
              <Toggle
                checked={t.needsPhoto}
                label={`${t.name}: needs photo`}
                onChange={(v) => patch(t.id, { needsPhoto: v })}
              />
            ),
          },
          {
            key: "on",
            label: "In use",
            render: (t) => (
              <Toggle checked={t.active} label={`${t.name}: in use`} onChange={(v) => patch(t.id, { active: v })} />
            ),
          },
        ]}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add payment type"
        cancel
        footer={
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/payment-types", { body: { ...f, countryId: f.countryId || null } });
                setOpen(false);
                setF({ name: "", kind: "MOBILE", countryId: "", needsPhoto: true });
                mutate();
                toast.ok("Saved.");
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
        <div className="space-y-3">
          <Field label="Name">
            <Input
              data-field="name"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="telebirr"
              autoFocus
            />
          </Field>
          <Field label="Type">
            <Select
              data-field="kind"
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value, needsPhoto: e.target.value !== "CASH" })}
            >
              <option value="MOBILE">Mobile money</option>
              <option value="BANK">Bank transfer</option>
              <option value="CASH">Cash</option>
            </Select>
          </Field>
          <Field label="Country">
            <Select
              data-field="countryId"
              value={f.countryId}
              onChange={(e) => setF({ ...f, countryId: e.target.value })}
            >
              <option value="">All countries</option>
              {c?.countries?.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          <Checkbox
            label="Worker must take a photo of the payment proof"
            checked={f.needsPhoto}
            onChange={(v) => setF({ ...f, needsPhoto: v })}
          />
        </div>
      </Modal>
    </>
  );
}
