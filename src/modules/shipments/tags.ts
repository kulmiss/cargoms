import { db } from "@/lib/db";
import { fail } from "@/lib/api";

/** The item tags in use, in the order of the list ("Other" is last). */
export const activeTags = () =>
  db.itemTag.findMany({
    where: { active: true },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

/**
 * The item tags of each new box, to save on the box. Every box needs one or more.
 * When the super admin turned all of them off, the worker writes what is inside, as before.
 */
export async function tagsOf(boxes: { tagIds: string[]; description: string }[]) {
  const tags = await activeTags();
  return boxes.map((b, i) => {
    const mine = tags.filter((t) => b.tagIds.includes(t.id));
    if (mine.length < new Set(b.tagIds).size)
      fail(400, `Box ${i + 1}: a tag was turned off. Please pick what is inside again.`, `boxes.${i}.tagIds`);
    if (!mine.length && tags.length) fail(400, `Box ${i + 1}: please pick what is inside.`, `boxes.${i}.tagIds`);
    if (!mine.length && !b.description)
      fail(400, `Box ${i + 1}: please write what is inside.`, `boxes.${i}.description`);
    return { tagIds: mine.map((t) => t.id), tagNames: mine.map((t) => t.name) };
  });
}
