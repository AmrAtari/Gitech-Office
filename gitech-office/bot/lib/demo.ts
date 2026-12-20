// Public demo mode (DEMO.bat): the whole app is reachable through the tunnel so
// testers can sign in from anywhere. It uses its own records and accounts, and
// never sends WhatsApp or email. Off unless GITECH_PUBLIC_DEMO=1.

import { allowAll, localDevStrict } from "@grok/agent-sdk/channels";

export const isDemo = () => process.env.GITECH_PUBLIC_DEMO === "1";

/** Who may reach the staff pages: this computer only, or anyone in demo mode (data routes still need a sign-in). */
export function staffAccess() {
  const local = localDevStrict();
  const open = allowAll();
  const access: typeof local = (request, info) => (isDemo() ? open(request, info) : local(request, info));
  return [access];
}

/** The demo accounts and their passwords, made by scripts/start-demo.mjs. */
export function demoAccounts(): { username: string; name: string; role: string; password: string }[] {
  if (!isDemo()) return [];
  try {
    return JSON.parse(process.env.GITECH_DEMO_ACCOUNTS ?? "[]");
  } catch {
    return [];
  }
}
