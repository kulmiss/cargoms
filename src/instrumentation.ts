// Runs once when the server starts. Checks the web address (https) and the database password, then starts the background jobs.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { appUrlProblem, dbPasswordProblem } = await import("./lib/https");
  const problem = appUrlProblem() ?? dbPasswordProblem();
  if (problem) {
    console.error(`The app will not start: ${problem}`);
    process.exit(1);
  }
  if (process.env.DISABLE_JOBS === "true") return;
  const { startJobs } = await import("./modules/jobs");
  startJobs();
}
