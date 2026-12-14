// Runs once when the server starts. Starts the background jobs.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DISABLE_JOBS === "true") return;
  const { startJobs } = await import("./modules/jobs");
  startJobs();
}
