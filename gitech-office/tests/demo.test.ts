// Public demo mode: no default password, no WhatsApp or email, and failed sign-ins are limited.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureAdmin, listUsers, verifyLogin } from "../bot/lib/auth.ts";
import { staffAccess } from "../bot/lib/demo.ts";
import type { FilesLike } from "../bot/lib/store.ts";
import { mailConfig } from "../bot/lib/tasks-mail.ts";
import { whatsappConfig } from "../bot/lib/whatsapp-cloud.ts";

class MemoryFiles implements FilesLike {
  data = new Map<string, string>();
  async read(path: string) {
    return this.data.get(path);
  }
  async write(path: string, text: string) {
    this.data.set(path, text);
  }
  async list(prefix = "") {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort().map((path) => ({ path }));
  }
  async exists(path: string) {
    return this.data.has(path);
  }
}

const fromOutside = () =>
  staffAccess()[0]!(new Request("https://x.trycloudflare.com/", { headers: { "x-forwarded-for": "203.0.113.9" } }), { requestIp: "127.0.0.1" } as never);

describe("public demo mode", () => {
  before(() => {
    Object.assign(process.env, {
      GITECH_PUBLIC_DEMO: "1",
      GITECH_DEMO_ACCOUNTS: JSON.stringify([{ username: "admin", name: "Demo Admin", role: "admin", password: "long-demo-password" }]),
      WHATSAPP_TOKEN: "t",
      WHATSAPP_PHONE_NUMBER_ID: "1",
      TASKS_MAIL_ADDRESS: "a@example.com",
      TASKS_MAIL_PASSWORD: "p",
    });
  });
  after(() => {
    for (const k of ["GITECH_PUBLIC_DEMO", "GITECH_DEMO_ACCOUNTS", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "TASKS_MAIL_ADDRESS", "TASKS_MAIL_PASSWORD"]) delete process.env[k];
  });

  it("seeds only the demo accounts, never the default password", async () => {
    const files = new MemoryFiles();
    await ensureAdmin(files);
    assert.equal((await listUsers(files)).length, 1);
    assert.equal(await verifyLogin(files, "admin", "1123"), null);
    assert.ok(await verifyLogin(files, "admin", "long-demo-password"));
  });

  it("locks a name after ten wrong passwords", async () => {
    const files = new MemoryFiles();
    await ensureAdmin(files);
    for (let i = 0; i < 10; i++) assert.equal(await verifyLogin(files, "admin", "wrong"), null);
    assert.equal(await verifyLogin(files, "admin", "long-demo-password"), null);
  });

  it("never sends WhatsApp or email", () => {
    assert.equal(whatsappConfig(), null);
    assert.equal(mailConfig(), null);
  });

  it("opens staff pages to outside visitors only in demo mode", async () => {
    assert.ok(await fromOutside());
    delete process.env.GITECH_PUBLIC_DEMO;
    assert.equal(await fromOutside(), null);
    process.env.GITECH_PUBLIC_DEMO = "1";
  });
});
