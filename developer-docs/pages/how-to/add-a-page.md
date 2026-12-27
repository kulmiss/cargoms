# Add a page

We make a page "Lost and found" at the address `/found`. The same steps are good for every page.

## 1. The page

Make the file `page.tsx` in a new folder `found` inside `src/app/(app)`. The name of the folder is the address.

```tsx
"use client";
import { PackageSearch } from "lucide-react";
import { useList } from "@/lib/use-list";
import { useApp } from "@/components/app-context";
import { Button, Empty, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as FoundGet } from "@/app/api/v1/found/route";

export default function FoundPage() {
  const { can, when } = useApp();
  const { data, loading } = useList<ApiData<typeof FoundGet>>("/found");
  return (
    <div>
      <PageHeader
        title="Lost and found"
        sub="Things people forgot at the branch."
        actions={can("found.add") && <Button>Add a thing</Button>}
      />
      <DataTable
        id="found"
        loading={loading}
        rows={data?.rows}
        columns={[
          { key: "what", label: "What", render: (r) => r.what },
          { key: "at", label: "When", render: (r) => when(r.at) },
        ]}
        empty={<Empty icon={<PackageSearch className="h-8 w-8" />} title="Nothing here" />}
      />
    </div>
  );
}
```

This is an example. For a real page with a list, a filter and a form, read `src/app/(app)/money-out/page.tsx`. All props of the table are in `src/components/data-table.tsx`.

## 2. The name in the browser tab

A page that runs in the browser cannot set its own name. So put a small `layout.tsx` next to it:

```code-of
src/app/(app)/money-out/layout.tsx
```

## 3. The menu

Add one line to `src/components/nav.ts`, in the right group:

```ts
{ href: "/found", label: "Lost and found", icon: PackageSearch, perm: "found.view", feature: "found" },
```

A person sees the line only with the right **and** when the feature is on. The same list also feeds the quick search and the menu on phones.

## 4. The data

The page needs an API address: [Add an API address](/how-to/add-an-api-address). Maybe also [a new right](/how-to/add-a-right) and [a new feature](/how-to/add-a-feature).

## 5. The help

[Add a help topic](/how-to/add-a-help-topic), so workers learn how to use it.

## Check

- [ ] Open it as a worker **without** the right. The menu line is not there. The address says "You are not allowed".
- [ ] Turn the feature off. The page is closed.
- [ ] Look at it on a phone (360 px), a tablet and a wide screen.
- [ ] Look at it in the dark theme.
- [ ] Use only the keyboard.
- [ ] Stop the server and open it. It says "This did not load", with "Try again".

More: [Screens](/how/screens), [Rules for screens](/rules/screens).
