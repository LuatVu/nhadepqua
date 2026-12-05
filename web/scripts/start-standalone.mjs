// Runs the production server the same way the Docker image does: the standalone
// bundle plus its static assets and public/ folder (next.config.ts: output "standalone").
import { cpSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";

const standalone = ".next/standalone";
if (!existsSync(`${standalone}/server.js`)) {
  console.error("No standalone build found. Run `pnpm build` first.");
  process.exit(1);
}
cpSync("public", `${standalone}/public`, { recursive: true });
cpSync(".next/static", `${standalone}/.next/static`, { recursive: true });

const portFlag = process.argv.indexOf("--port");
const port = portFlag !== -1 ? process.argv[portFlag + 1] : (process.env.PORT ?? "3000");
const child = spawn(process.execPath, [`${standalone}/server.js`], {
  stdio: "inherit",
  env: { ...process.env, PORT: port, HOSTNAME: process.env.HOSTNAME ?? "0.0.0.0" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
