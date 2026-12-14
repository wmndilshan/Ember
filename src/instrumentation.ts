export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.EXECUTION_MODE === "inngest") return;

  const { failInterruptedExecutions, startInlineScheduler } = await import(
    "@/engine/scheduler"
  );
  await failInterruptedExecutions().catch((error) =>
    console.error("Startup cleanup failed:", error),
  );
  startInlineScheduler();
}
