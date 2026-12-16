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
await new Promise((r) => setTimeout(r, 900));

// Force the redesigned script even if an older extension already painted.
const injected = await send("Runtime.evaluate", {
  expression: contentJs,
  awaitPromise: false,
  returnByValue: true,
});
await new Promise((r) => setTimeout(r, 1500));

const check = await send("Runtime.evaluate", {
  expression: `(() => {
    const row = document.querySelector('.bsv-row');
    const ico = document.querySelector('.bsv-ico');
    const shell = document.querySelector('.bsv-shell');
    const hero = document.querySelector('.bsv-hero');
    const rs = row ? getComputedStyle(row) : null;
    const is = ico ? getComputedStyle(ico) : null;
    const bodyCs = getComputedStyle(document.body);
    return {
      title: document.title,
      marker: document.body && document.body.getAttribute('data-blower-svn-gui'),
      hasShell: !!shell,
      hasPath: !!document.querySelector('.bsv-path'),
      hasFilter: !!document.querySelector('#bsv-filter'),
      rowCount: document.querySelectorAll('.bsv-row').length,
      dirRows: document.querySelectorAll('.bsv-row[data-kind="dir"]').length,
      sample: [...document.querySelectorAll('.bsv-row .bsv-name')].slice(0,5).map(n => n.textContent.trim()),
      pathText: (document.querySelector('.bsv-path') || {}).textContent || '',
      bodyAlignItems: bodyCs.alignItems,
      bodyFontSize: bodyCs.fontSize,
      viewportWidth: window.innerWidth,
      shellWidth: shell ? Math.round(shell.getBoundingClientRect().width) : 0,
      shellWidthRatio: shell ? +(shell.getBoundingClientRect().width / window.innerWidth).toFixed(3) : 0,
      heroTextAlign: hero ? getComputedStyle(hero).textAlign : null,
      rowHeight: row ? Math.round(row.getBoundingClientRect().height) : null,
      rowGap: (() => {
        const items = [...document.querySelectorAll('.bsv-list > li')];
        if (items.length < 2) return null;
        const a = items[0].getBoundingClientRect();
        const b = items[1].getBoundingClientRect();
        // Same column: gap = next.top - prev.bottom; cross-column skips.
        if (Math.abs(a.left - b.left) < 2) return Math.round(b.top - a.bottom);
        const sameCol = items.find((li, i) => i > 0 && Math.abs(items[0].getBoundingClientRect().left - li.getBoundingClientRect().left) < 2);
        if (!sameCol) return null;
        return Math.round(sameCol.getBoundingClientRect().top - a.bottom);
      })(),
      iconSize: ico ? Math.round(ico.getBoundingClientRect().width) : null,
      nameFontSize: document.querySelector('.bsv-name') ? getComputedStyle(document.querySelector('.bsv-name')).fontSize : null,
      listColumns: document.querySelector('.bsv-list') ? getComputedStyle(document.querySelector('.bsv-list')).columnCount : null,
      downloadButtons: document.querySelectorAll('.bsv-dl').length,
      fileDownloads: document.querySelectorAll('.bsv-dl[data-kind="file"]').length,
      dirDownloads: document.querySelectorAll('.bsv-dl[data-kind="dir"]').length,
      marker: document.body && document.body.getAttribute('data-blower-svn-gui'),
      oldUiGone: !(document.body && document.body.innerText || '').includes('via Blower SVN GUI')
    };
  })()`,
  returnByValue: true,
});
console.log(
  JSON.stringify(
    {
      url: page.url,
      injectedError: injected.exceptionDetails || null,
      check: check.result.value,
    },
    null,
    2
  )
);
ws.close();
