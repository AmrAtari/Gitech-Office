// Short addresses for the office pages. The Agent SDK always mounts channels at
// /gitech-office/v1/channels/<name>/, so this file (loaded into the server with
// --import by start-office.mjs) rewrites the short path on the incoming request
// before the SDK routes it. Only the path changes: the caller's address and Host
// header are untouched, so "this computer only" routes stay that way.
import http from "node:http";

const V1 = "/gitech-office/v1";
const PAGES = { maintenance: "office", contracts: "contracts", projects: "projects", technician: "technician", tasks: "tasks", task: "task-link" };

export function rewrite(url) {
  const q = url.indexOf("?");
  const path = q < 0 ? url : url.slice(0, q);
  const query = q < 0 ? "" : url.slice(q);
  const office = `${V1}/channels/office/`;
  if (path === V1 || path === `${V1}/`) return office + query;
  if (path === `${V1}/login` || path.startsWith(`${V1}/api/`)) return office + path.slice(V1.length + 1) + query;
  for (const [short, channel] of Object.entries(PAGES)) {
    const prefix = `${V1}/${short}`;
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return `${V1}/channels/${channel}/${path.slice(prefix.length + 1)}${query}`;
    }
  }
  return url;
}

const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (event, ...args) {
  if (event === "request" && typeof args[0]?.url === "string") args[0].url = rewrite(args[0].url);
  return emit.call(this, event, ...args);
};
