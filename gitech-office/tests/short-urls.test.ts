// The short addresses (scripts/short-urls.mjs).
import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
// @ts-expect-error plain JavaScript module without type declarations
import { rewrite } from "../scripts/short-urls.mjs";

const C = "/gitech-office/v1/channels";
describe("short addresses", () => {
  const cases: [string, string][] = [
    ["/gitech-office/v1", `${C}/office/`],
    ["/gitech-office/v1/", `${C}/office/`],
    ["/gitech-office/v1/login", `${C}/office/login`],
    ["/gitech-office/v1/api/me", `${C}/office/api/me`],
    ["/gitech-office/v1/maintenance", `${C}/office/`],
    ["/gitech-office/v1/maintenance/api/reports?q=a", `${C}/office/api/reports?q=a`],
    ["/gitech-office/v1/contracts/", `${C}/contracts/`],
    ["/gitech-office/v1/contracts/api/overview", `${C}/contracts/api/overview`],
    ["/gitech-office/v1/technician/api/submit", `${C}/technician/api/submit`],
    ["/gitech-office/v1/projects/", `${C}/projects/`],
    ["/gitech-office/v1/projects/api/projects", `${C}/projects/api/projects`],
    ["/gitech-office/v1/health", "/gitech-office/v1/health"],
    ["/gitech-office/v1/contractsX", "/gitech-office/v1/contractsX"],
    [`${C}/office/api/me`, `${C}/office/api/me`],
  ];
  for (const [from, to] of cases) it(`${from} -> ${to}`, () => assert.equal(rewrite(from), to));

  it("is applied to a real request, with the Host header unchanged", async () => {
    let seen: { url?: string; host?: string } = {};
    const server = http.createServer((req, res) => {
      seen = { url: req.url, host: req.headers.host };
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    await new Promise<void>((resolve, reject) => {
      http.get({ host: "127.0.0.1", port, path: "/gitech-office/v1/contracts/", agent: false, headers: { host: "example.test" } }, (res) => {
        res.resume().on("end", resolve);
      }).on("error", reject);
    });
    server.close();
    assert.deepEqual(seen, { url: `${C}/contracts/`, host: "example.test" });
  });
});
