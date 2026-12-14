/**
 * Arranca `next dev` con la base de datos SQLite local.
 *
 * - Crea/usa .data/loanmanager.db
 * - Cuenta inicial: admin@loanmanager.local / admin1234
 * - Se puede personalizar con DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD
 */

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const env = {
  ...process.env,
  DEV_DB: "sqlite",
  DEV_DB_PATH: process.env.DEV_DB_PATH || path.join(".data", "loanmanager.db"),
};

console.log("");
console.log("  LoanManager Pro · modo desarrollo con SQLite");
console.log("  Base de datos: " + env.DEV_DB_PATH);
console.log("  Cuenta inicial: " + (env.DEV_ADMIN_EMAIL || "admin@loanmanager.local"));
console.log("  Contraseña inicial: " + (env.DEV_ADMIN_PASSWORD || "admin1234"));
console.log("");

const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
