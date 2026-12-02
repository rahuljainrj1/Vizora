import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const workerPath = fileURLToPath(new URL("./catalogue-worker.mjs", import.meta.url));
const app = spawn(process.execPath, [next, "dev", ...process.argv.slice(2)], { stdio: "inherit" });
const worker = spawn(process.execPath, ["--env-file-if-exists=.env.local", workerPath], { stdio: "inherit" });

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  app.kill(signal);
  worker.kill(signal);
}

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));

app.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 143);
  stop("SIGTERM");
});
app.on("error", error => {
  console.error("Could not start Next.js:", error.message);
  process.exitCode = 1;
  stop("SIGTERM");
});
worker.on("error", error => {
  console.error("Could not start the catalogue worker:", error.message);
});
worker.on("exit", code => {
  if (!stopping) console.error(`Catalogue worker stopped (exit ${code ?? "unknown"}). PDF imports will wait until a worker is running.`);
});
