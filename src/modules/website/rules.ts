import { z } from "zod";
import { isOurFile } from "@/lib/storage";
import {
  PARTS,
  partOrder,
  TEXTS,
  WEBSITE_LIMITS as L,
  type PartKey,
  type TextKey,
  wrongWord,
  wrongWordText,
} from "@/lib/website";

// What the server accepts from the "Landing page" screen.

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A color must look like #ffee00.");
const text = (name: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${name}: ${max} letters at most.`)
    .superRefine((v, ctx) => {
      const w = wrongWord(v);
      if (w) ctx.addIssue({ code: "custom", message: `${name}: ${wrongWordText(w)}` });
    });

const oneText = (key: TextKey) =>
  text(`${PARTS[key.split(".")[0] as PartKey].name}, ${TEXTS[key].label}`, TEXTS[key].max).optional();
const texts = z
  .strictObject(
    Object.fromEntries((Object.keys(TEXTS) as TextKey[]).map((k) => [k, oneText(k)])) as Record<
      TextKey,
      ReturnType<typeof oneText>
    >,
  )
  // An empty box, or the first words typed again: not a change. The first words can get better in an update.
  .transform(
    (all) =>
      Object.fromEntries(Object.entries(all).filter(([k, v]) => v && v !== TEXTS[k as TextKey].text)) as typeof all,
  );

// Only a photo that was uploaded here: a link to another website would show that website every visitor.
const picture = z
  .string()
  .max(500)
  .refine(
    (u) => u === "" || ((u.startsWith("/api/v1/files/branding/") || !u.startsWith("/")) && isOurFile(u)),
    "Please upload the picture here. A link to another website is not allowed.",
  );
const partKeys = z.array(z.string().max(30)).max(50);

export const websiteSchema = z
  .strictObject({
    mainColor: color,
    accentColor: color,
    topImage: picture,
    texts,
    questions: z
      .array(z.strictObject({ q: text("Question", L.question), a: text("Answer", L.answer) }))
      .max(L.questions, `You can have ${L.questions} questions, not more.`)
      .nullable(),
    reviews: z
      .array(
        z.strictObject({
          name: text("Name", L.name),
          city: text("City", L.name),
          text: text("What they say", L.review),
        }),
      )
      .max(L.reviews, `You can have the words of ${L.reviews} customers, not more.`),
    own: z
      .array(
        z.strictObject({
          id: z.string().regex(/^own-[a-z0-9]{1,20}$/, "This part has a wrong name. Please open the page again."),
          title: text("Title of your part", L.ownTitle),
          text: text("Text of your part", L.ownText),
          image: picture,
        }),
      )
      .max(L.own, `You can add ${L.own} parts, not more.`)
      .refine(
        (l) => new Set(l.map((o) => o.id)).size === l.length,
        "Two parts are the same. Please open the page again.",
      ),
    order: partKeys,
    hidden: partKeys,
  })
  // Only parts that exist, and always saved the same way. So "nothing changed" is easy to see.
  .transform((site) => {
    const order = partOrder(site);
    const isFirst = order.join() === partOrder({ ...site, order: [] }).join();
    return { ...site, order: isFirst ? [] : order, hidden: order.filter((p) => site.hidden.includes(p)) };
  });
