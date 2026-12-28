import { route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { check } from "@/modules/system/service";

// Look on GitHub if there is a new version. Nothing changes.
export const POST = route({ perm: ONLY_SUPER_ADMIN }, async () => check());
