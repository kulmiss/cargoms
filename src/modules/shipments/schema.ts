import { z } from "zod";
import { money, personName, photoUrl, MAX_TEXT } from "@/lib/limits";
import { MAX_TAGS } from "@/lib/item-tag";
import { round2 } from "@/lib/money";

export const BoxSchema = z.object({
  categoryId: z.string().min(1, "Please pick a category for each box."),
  // What is inside: item tags from the list, and more details if needed (see tags.ts).
  tagIds: z.array(z.string()).max(MAX_TAGS, `What is inside: ${MAX_TAGS} tags at most for one box.`).default([]),
  description: z
    .string()
    .trim()
    .max(MAX_TEXT, `More details: ${MAX_TEXT} letters max.`)
    .refine((t) => !t || t.length >= 2, "More details: please type at least 2 letters, or leave it empty.")
    .default(""),
  declaredValue: money("The value").default(0),
  // The database keeps 2 decimals, so the price is made with that same weight (2.555 kg -> 2.56 kg).
  weightKg: z.coerce
    .number()
    .positive("Weight must be more than 0.")
    .max(100000)
    .transform(round2)
    .refine((n) => n >= 0.01, "Weight must be at least 0.01 kg.")
    .nullable()
    .optional(),
  photoUrl: photoUrl(),
});

export const ShipmentSchema = z.object({
  originBranchId: z.string().optional(), // only for people who see all branches
  destBranchId: z.string().min(1, "Please pick the pickup branch."),
  sender: z.object({
    phone: z.string().min(5, "Please type the sender's phone.").max(30),
    name: personName("Please type the sender's name."),
  }),
  receiver: z.object({
    phone: z.string().min(5, "Please type the receiver's phone.").max(30),
    name: personName("Please type the receiver's name."),
  }),
  boxes: z.array(BoxSchema).min(1, "Add at least one box.").max(50),
  payer: z.enum(["SENDER", "RECEIVER"]),
  currency: z.string().length(3),
  discount: money("The discount").default(0),
  // The total the worker saw on the screen. The save stops if the real one is different (a price changed
  // after the form was opened), so the customer never pays another amount than the one that is written down.
  expectTotal: z.number().optional(),
  discountReason: z.string().trim().max(MAX_TEXT).optional(),
  // Loyalty reward. expectPercent = the % the worker saw on the screen (the save stops if it changed).
  // remove = the worker sets the loyalty discount to 0 (needs the right and a reason). The reward moves to the next shipment.
  loyalty: z
    .object({
      expectPercent: z.number().int().min(0).max(100).optional(),
      remove: z.boolean().default(false),
      removeReason: z.string().trim().max(MAX_TEXT, `Reason: ${MAX_TEXT} letters max.`).optional(),
    })
    .default({ remove: false }),
  note: z.string().max(500, "The note is too long (500 letters max).").default(""),
  // Branch supplies used to pack this shipment (bags, tape...). The branch count goes down.
  supplies: z
    .array(
      z.object({
        itemId: z.string().min(1),
        qty: z.coerce
          .number()
          .int("Please type whole numbers for supplies.")
          .min(1)
          .max(1000, "Too many supplies for one shipment."),
      }),
    )
    .max(20)
    .default([]),
  payment: z
    .object({ paymentTypeId: z.string().min(1, "Please pick how the sender pays."), proofUrl: photoUrl() })
    .optional(),
});

export type ShipmentInput = z.infer<typeof ShipmentSchema>;
