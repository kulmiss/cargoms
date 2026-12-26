"use client";
import { useState } from "react";
import { newKey, type FormKey } from "@/lib/client";

/** One key for this form. Give it to api(..., { once }), so pressing Save again never saves two times. */
export const useFormKey = () => useState<FormKey>(() => ({ key: newKey() }))[0];
