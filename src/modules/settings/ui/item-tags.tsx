"use client";
// Settings, tab Item tags: what can be inside a box. Only the super admin sees it.
import { useState } from "react";
import useSWR from "swr";
import { Pencil, Plus } from "lucide-react";
import { api, errorText, fetcher } from "@/lib/client";
import { Button, Field, Input, Modal, Toggle, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as ItemTagsGet } from "@/app/api/v1/item-tags/route";

export function ItemTags() {
  const { data, mutate } = useSWR<ApiData<typeof ItemTagsGet>>("/item-tags", fetcher);
  // The window to add one (id = null) or to change a name.
  const [form, setForm] = useState<{ id: string | null; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const turn = async (id: string, active: boolean) => {
    try {
      await api(`/item-tags/${id}`, { method: "PATCH", body: { active } });
      void mutate();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const save = async () => {
    if (!form || busy) return;
    setBusy(true);
    try {
      await api(form.id ? `/item-tags/${form.id}` : "/item-tags", {
        method: form.id ? "PATCH" : "POST",
        body: { name: form.name },
      });
      setForm(null);
      void mutate();
      toast.ok("Saved.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        What can be inside a box. The counter worker picks one or more for each box, and they show on the receipt. They
        do not change the price. A new name is only for new items.
      </p>
      <DataTable
        id="item-tags"
        rows={data?.tags}
        search={{ placeholder: "Search item tags" }}
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ id: null, name: "" })}>
            Add tag
          </Button>
        }
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            text: (k) => k.name,
            render: (k) => <span className="[overflow-wrap:anywhere]">{k.name}</span>,
          },
          {
            key: "on",
            label: "In use",
            render: (k) => (
              <span className="inline-block align-middle">
                <Toggle checked={k.active} label={`${k.name}: in use`} onChange={(v) => void turn(k.id, v)} />
              </span>
            ),
          },
          {
            key: "change",
            label: "",
            className: "text-right",
            render: (k) => (
              <Button
                size="sm"
                variant="secondary"
                icon={<Pencil className="h-3.5 w-3.5" />}
                aria-label={`Change ${k.name}`}
                onClick={() => setForm({ id: k.id, name: k.name })}
              >
                Change
              </Button>
            ),
          },
        ]}
      />
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Change item tag" : "Add item tag"}
        cancel
        footer={
          <Button loading={busy} onClick={save}>
            Save
          </Button>
        }
      >
        <Field label="Name">
          <Input
            data-field="name"
            value={form?.name ?? ""}
            maxLength={60}
            placeholder="Clothes"
            autoFocus
            onChange={(e) => setForm((f) => f && { ...f, name: e.target.value })}
          />
        </Field>
      </Modal>
    </>
  );
}
