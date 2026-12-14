import { route } from "@/lib/api";
import { db } from "@/lib/db";

export const GET = route({ perm: "features.manage" }, async () => {
  const history = await db.featureSwitchChange.findMany({ orderBy: { at: "desc" }, take: 200 });
  return { history };
});
