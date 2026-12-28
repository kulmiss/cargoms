import { route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { overview } from "@/modules/system/service";

// The page "Update and backup": the version, the last updates and the backup file.
export const GET = route({ perm: ONLY_SUPER_ADMIN }, async () => overview());
