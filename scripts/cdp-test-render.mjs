import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentJs = fs.readFileSync(
  path.join(__dirname, "..", "extension", "content.js"),
  "utf8"
);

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

const loadDone = new Promise((resolve) => {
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
await send("Page.reload", { ignoreCache: true });
await loadDone;
await new Promise((r) => setTimeout(r, 500));

const injected = await send("Runtime.evaluate", {
  expression: contentJs,
  returnByValue: true,
});
await new Promise((r) => setTimeout(r, 500));
const check = await send("Runtime.evaluate", {
  expression: `({
    title: document.title,
    marker: document.body && document.body.getAttribute('data-blower-svn-gui'),
    hasRev: !!document.querySelector('.rev'),
    dirCount: document.querySelectorAll('div.dir').length,
    fileCount: document.querySelectorAll('div.file').length,
    sampleDirs: [...document.querySelectorAll('div.dir a')].slice(0,5).map(a => a.textContent.trim()),
    bodyText: (document.body && document.body.innerText || '').slice(0, 400),
    contentType: document.contentType,
    xsltWarningGone: !(document.body && document.body.innerText || '').includes('XSLT')
  })`,
  returnByValue: true,
});
console.log(JSON.stringify({ injectedError: injected.exceptionDetails || null, check: check.result.value }, null, 2));
ws.close();
