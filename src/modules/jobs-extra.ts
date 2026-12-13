// More background jobs, added by each module.
export function extraJobs(): { name: string; everyMin: number; run: () => Promise<unknown> }[] {
  return [
    { name: "pickup.not_picked_up", everyMin: 30, run: async () => (await import("./pickup-jobs")).markNotPickedUp() },
  ];
}
