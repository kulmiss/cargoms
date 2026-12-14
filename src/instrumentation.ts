// Runs once when the server starts. Checks the web address (https), then starts the background jobs.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { appUrlProblem } = await import("./lib/https");
  const problem = appUrlProblem();
  if (problem) {
    console.error(`CargoMS will not start: ${problem}`);
    process.exit(1);
  }
  if (process.env.DISABLE_JOBS === "true") return;
  const { startJobs } = await import("./modules/jobs");
  startJobs();
}
