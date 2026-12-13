import { z } from "zod";

export const BoxSchema = z.object({
  categoryId: z.string().min(1, "Please pick a category for each box."),
  description: z.string().trim().min(2, "Please write what is inside each box."),
  declaredValue: z.coerce.number().min(0).default(0),
  weightKg: z.coerce.number().positive("Weight must be more than 0.").max(100000).nullable().optional(),
  photoUrl: z.string().nullable().optional(),
});

export const ShipmentSchema = z.object({
  originBranchId: z.string().optional(), // only for people who see all branches
  destBranchId: z.string().min(1, "Please pick the pickup branch."),
  sender: z.object({ phone: z.string().min(5, "Please type the sender's phone."), name: z.string().trim().min(2, "Please type the sender's name.") }),
  receiver: z.object({ phone: z.string().min(5, "Please type the receiver's phone."), name: z.string().trim().min(2, "Please type the receiver's name.") }),
  boxes: z.array(BoxSchema).min(1, "Add at least one box.").max(50),
  payer: z.enum(["SENDER", "RECEIVER"]),
  currency: z.string().length(3),
  discount: z.coerce.number().min(0).default(0),
  discountReason: z.string().trim().optional(),
  note: z.string().max(500).default(""),
  payment: z.object({ paymentTypeId: z.string().min(1, "Please pick how the sender pays."), proofUrl: z.string().nullable().optional() }).optional(),
});

export type ShipmentInput = z.infer<typeof ShipmentSchema>;
