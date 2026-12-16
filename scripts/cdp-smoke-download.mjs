import fs from "node:fs";

const list = await (await fetch("http://127.0.0.1:9222/json/list")).json();
const page = list.find((t) => t.type === "page" && /\/svn\//.test(t.url));
if (!page) {
  console.error("No SVN page");
  process.exit(1);
}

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
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});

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
await send("Page.navigate", {
  url: "http://192.168.20.3/svn/ind/branches/UICS2021/",
});
await load;
await new Promise((r) => setTimeout(r, 800));

const contentJs = fs.readFileSync(
  new URL("../extension/content.js", import.meta.url),
  "utf8"
);
await send("Runtime.evaluate", { expression: contentJs });
await new Promise((r) => setTimeout(r, 1200));

const check = await send("Runtime.evaluate", {
  expression: `({
    dirDl: document.querySelectorAll('.bsv-dl[data-kind="dir"]').length,
    fileDl: document.querySelectorAll('.bsv-dl[data-kind="file"]').length,
    columns: getComputedStyle(document.querySelector('.bsv-list')).columnCount,
    rowH: Math.round(document.querySelector('.bsv-item').getBoundingClientRect().height),
    font: getComputedStyle(document.body).fontSize,
    shell: Math.round(document.querySelector('.bsv-shell').getBoundingClientRect().width)
  })`,
  returnByValue: true,
});
console.log("dirs", JSON.stringify(check.result.value, null, 2));

const smoke = await send("Runtime.evaluate", {
  expression: `(async () => {
    const btn = document.querySelector('.bsv-dl[data-kind="dir"]');
    if (!btn) return { ok: false, reason: "no-dir-btn" };
    btn.click();
    await new Promise((r) => setTimeout(r, 4000));
    return {
      ok: true,
      kind: btn.getAttribute("data-kind"),
      label: btn.textContent,
      title: btn.title || "",
    };
  })()`,
  awaitPromise: true,
  returnByValue: true,
});
console.log("smoke", JSON.stringify(smoke.result.value, null, 2));
ws.close();
