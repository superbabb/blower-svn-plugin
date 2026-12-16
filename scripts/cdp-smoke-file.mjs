import fs from "node:fs";
const list = await (await fetch("http://127.0.0.1:9222/json/list")).json();
const page = list.find((t) => t.type === "page" && /\/svn\//.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 1;
const pending = new Map();
function send(method, params = {}) {
  const mid = id++;
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
await send("Runtime.enable");
await send("Page.enable");
const load = new Promise((resolve) => {
  const handler = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === "Page.loadEventFired") {
      ws.removeEventListener("message", handler);
      resolve();
    }
  };
  ws.addEventListener("message", handler);
  setTimeout(resolve, 8000);
});
await send("Page.navigate", { url: "http://192.168.20.3/svn/ind/self_help_terminal/Product_Prototype/Service/HB_Server/" });
await load;
await new Promise((r) => setTimeout(r, 700));
const contentJs = fs.readFileSync("D:/Projects/blower/blower-svn-plugin/extension/content.js", "utf8");
await send("Runtime.evaluate", { expression: contentJs });
await new Promise((r) => setTimeout(r, 1000));
const smoke = await send("Runtime.evaluate", {
  expression: `(async () => {
    const btn = document.querySelector('.bsv-dl[data-kind="file"]');
    if (!btn) return { ok: false };
    const name = btn.getAttribute("data-name");
    btn.click();
    await new Promise((r) => setTimeout(r, 3000));
    return { ok: true, name, label: btn.textContent };
  })()`,
  awaitPromise: true,
  returnByValue: true,
});
console.log(JSON.stringify(smoke.result.value, null, 2));
ws.close();
