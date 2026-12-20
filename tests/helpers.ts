import { READY_ROLES } from "@/lib/permissions";

const MAP: Record<string, string> = {
  OWNER: "owner",
  MANAGER: "branch_manager",
  COUNTER: "counter_worker",
  DRIVER: "driver",
};
export function hasPerm(role: keyof typeof MAP, perm: string) {
  const r = READY_ROLES.find((x) => x.key === MAP[role]);
  return !!r?.permissions.includes(perm);
}
