// Starts GITECH Office and, when cloudflared is installed, a Cloudflare quick
// tunnel so technicians can send reports from anywhere (mobile data too).
// The tunnel's public address is written to .agent-public-url, where the
// dashboard's "Technician link" button picks it up. Only the technician page is
// usable through it: every other route accepts requests from this computer only.
//
// Usage: node scripts/start-office.mjs   (RUN.bat does this)
// Env:   GITECH_PORT (default 3000), GITECH_NO_TUNNEL=1 to skip the tunnel,
//        GITECH_STATE_ROOT to keep the records somewhere else (testing).

import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const port = process.env.GITECH_PORT || "3000";
const urlFile = join(process.cwd(), process.env.GITECH_URL_FILE || ".agent-public-url");
const children = [];

// A second copy on the same port must stop here, before it deletes the running copy's address file.
await new Promise((resolve) => {
  const probe = createServer();
  probe.once("error", () => {
    console.log(`Port ${port} is already in use: this office is probably running in another window. Nothing was started.`);
    process.exit(1);
  });
  probe.listen(Number(port), "0.0.0.0", () => probe.close(resolve));
});
rmSync(urlFile, { force: true });

function findCloudflared() {
  for (const p of [
    process.env.CLOUDFLARED_PATH,
    "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
    "C:\\Program Files\\cloudflared\\cloudflared.exe",
  ]) {
    if (p && existsSync(p)) return p;
  }
  return "cloudflared"; // on PATH, if installed another way
}

function stopAll(code = 0) {
  rmSync(urlFile, { force: true });
  for (const c of children) {
    try { c.kill(); } catch {}
  }
  process.exit(code);
}
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

// 1. The office itself.
const office = spawn(
  "npx",
  ["agent-sdk", "serve", "--dir", ".", "--host", "0.0.0.0", "--port", port, "--no-playground", "--no-docs",
    ...(process.env.GITECH_STATE_ROOT ? ["--state-root", process.env.GITECH_STATE_ROOT] : [])],
  {
    stdio: "inherit",
    shell: process.platform === "win32",
    // Short addresses (/gitech-office/v1/contracts/ and friends).
    env: { ...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${new URL("./short-urls.mjs", import.meta.url).href}`].filter(Boolean).join(" ") },
  },
);
children.push(office);
office.on("exit", (code) => stopAll(code ?? 0));

// 2. The public tunnel. With GITECH_TUNNEL_TOKEN (a Cloudflare named tunnel) and
// GITECH_PUBLIC_URL in .env.local, the address stays the same after every restart.
function setting(name) {
  if (process.env[name]) return process.env[name].trim();
  try {
    return new RegExp(`^${name}=(.*)$`, "m").exec(readFileSync(".env.local", "utf8"))?.[1].trim() ?? "";
  } catch { return ""; }
}
const tunnelToken = setting("GITECH_TUNNEL_TOKEN");
const fixedUrl = setting("GITECH_PUBLIC_URL");
if (process.env.GITECH_NO_TUNNEL === "1") {
  console.log("[tunnel] skipped (GITECH_NO_TUNNEL=1). Technicians can send reports from the office Wi-Fi only.");
} else {
  let announced = false;
  // The token goes in the environment, not on the command line, where other programs could read it.
  const tunnel = spawn(findCloudflared(), tunnelToken ? ["tunnel", "--no-autoupdate", "run"] : ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`], {
    stdio: ["ignore", "pipe", "pipe"],
    env: tunnelToken ? { ...process.env, TUNNEL_TOKEN: tunnelToken } : process.env,
  });
  if (tunnelToken) console.log(`[tunnel] Using the fixed address ${fixedUrl || "(set GITECH_PUBLIC_URL in .env.local so links use it)"}`);
  children.push(tunnel);
  const watch = (chunk) => {
    const m = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !announced && !tunnelToken) {
      announced = true;
      writeFileSync(urlFile, m[0] + "\n");
      console.log(`\n[tunnel] Public address ready: ${m[0]}`);
      console.log('[tunnel] Open the dashboard and click "Technician link" for the link to send to technicians.');
      console.log("[tunnel] This address changes every time the office restarts: send the new link after a restart.\n");
    }
  };
  tunnel.stdout.on("data", watch);
  tunnel.stderr.on("data", watch);
  tunnel.on("error", () => {
    console.log("[tunnel] cloudflared is not installed, so reports can only come from the office Wi-Fi. See README: Technician reports.");
  });
  tunnel.on("exit", (code) => {
    rmSync(urlFile, { force: true });
    if (announced) console.log(`[tunnel] stopped (code ${code}). Technicians outside the office Wi-Fi cannot send reports until the office restarts.`);
  });
}
