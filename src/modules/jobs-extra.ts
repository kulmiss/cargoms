// More background jobs, added by each module.
export function extraJobs(): { name: string; everyMin: number; run: () => Promise<unknown> }[] {
  return [];
}
