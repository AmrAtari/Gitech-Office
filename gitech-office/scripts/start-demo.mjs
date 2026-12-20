// Public demo for testers: the whole app through a temporary Cloudflare link,
// with its own records and accounts and no WhatsApp or email. The real office
// (RUN.bat) is not touched and can run at the same time.
//
// Usage: node scripts/start-demo.mjs   (DEMO.bat does this)

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const accountsFile = join(process.cwd(), ".demo-accounts.json");
if (!existsSync(accountsFile)) {
  const accounts = [
    ["admin", "Demo Admin", "admin"],
    ["manager", "Demo Manager", "manager"],
    ["technician", "Demo Technician", "technician"],
    ["maintenance", "Demo Maintenance", "maintenance"],
    ["operations", "Demo Operations", "operations_manager"],
    ["contracts", "Demo Contracts", "contracts"],
    ["projects", "Demo Projects", "projects"],
  ].map(([username, name, role]) => ({ username, name, role, password: randomBytes(9).toString("base64url") }));
  writeFileSync(accountsFile, JSON.stringify(accounts, null, 2) + "\n");
}

process.env.GITECH_PUBLIC_DEMO = "1";
process.env.GITECH_DEMO_ACCOUNTS = JSON.stringify(JSON.parse(readFileSync(accountsFile, "utf8")));
process.env.GITECH_PORT = process.env.GITECH_DEMO_PORT || "3002";
process.env.GITECH_STATE_ROOT = ".demo-state"; // relative: the folder path may contain spaces
process.env.GITECH_URL_FILE = ".agent-demo-url";
delete process.env.GITECH_NO_TUNNEL;

console.log("\nDEMO MODE: test records only, WhatsApp and email are off.");
console.log(`Tester accounts and passwords: ${accountsFile}`);
console.log('When "[tunnel] Public address ready" appears, send testers that address followed by /gitech-office/v1/login\n');

await import("./start-office.mjs");
