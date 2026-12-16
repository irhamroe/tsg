import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npxCmd = isWin ? "npx.cmd" : "npx";

const server = spawn(npxCmd, ["tsx", "watch", "server/index.ts"], {
  stdio: "inherit",
  env: { ...process.env, PORT: process.env.PORT || "3001" },
  shell: isWin,
});

const client = spawn(npxCmd, ["vite"], {
  stdio: "inherit",
  shell: isWin,
});

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
