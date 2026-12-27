"use client";
// Used by more than one part of the New shipment form.
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsFormDataGet } from "@/app/api/v1/shipments/form-data/route";
import type { GET as CustomersLookupGet } from "@/app/api/v1/customers/lookup/route";

export type LastReceiver = NonNullable<ApiData<typeof CustomersLookupGet>["receivers"]>[number];

export type Category = ApiData<typeof ShipmentsFormDataGet>["categories"][number];

export type Tag = ApiData<typeof ShipmentsFormDataGet>["tags"][number];

export type Box = {
  key: number;
  categoryId: string;
  /** The item tags: what is inside. */
  tagIds: string[];
  description: string;
  declaredValue: string;
  weightKg: string;
  photoUrl: string | null;
};

/** With more cities than this, a list is faster to read than buttons. */
export const MAX_CITY_BUTTONS = 12;

export const TOO_MUCH = "The discount is bigger than the price.";

export const emptyBox = (k: number, categoryId = ""): Box => ({
  key: k,
  categoryId,
  tagIds: [],
  description: "",
  declaredValue: "",
  weightKg: "",
  photoUrl: null,
});
