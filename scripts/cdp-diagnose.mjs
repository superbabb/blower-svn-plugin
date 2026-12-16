const wsUrl =
  process.argv[2] ||
  "ws://127.0.0.1:9222/devtools/page/9A1A69394158B40F083EB695A3C54830";

const ws = new WebSocket(wsUrl);
let id = 1;
const pending = new Map();
const consoleMsgs = [];
const exceptions = [];
const networkFails = [];
const badResponses = [];
const requests = [];

function send(method, params = {}) {
  const mid = id++;
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject, method });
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
  } else if (msg.method === "Runtime.consoleAPICalled") {
    consoleMsgs.push({
      type: msg.params.type,
      args: (msg.params.args || []).map(
        (a) => a.value ?? a.description ?? a.type
      ),
    });
  } else if (msg.method === "Runtime.exceptionThrown") {
    exceptions.push(
      msg.params.exceptionDetails?.text ||
        msg.params.exceptionDetails?.exception?.description ||
        JSON.stringify(msg.params.exceptionDetails)
    );
  } else if (msg.method === "Network.requestWillBeSent") {
    requests.push({
      id: msg.params.requestId,
      url: msg.params.request.url,
      method: msg.params.request.method,
      type: msg.params.type,
    });
  } else if (msg.method === "Network.loadingFailed") {
    networkFails.push(msg.params);
  } else if (msg.method === "Network.responseReceived") {
    const r = msg.params.response;
    if (r.status >= 400) {
      badResponses.push({ url: r.url, status: r.status, mime: r.mimeType });
    }
  }
};

ws.onopen = async () => {
  try {
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Log.enable");
    await send("Page.enable");

    const expr = `({
      title: document.title,
      url: location.href,
      readyState: document.readyState,
      contentType: document.contentType,
      bodyText: ((document.body && document.body.innerText) || "").slice(0, 2500),
      bodyHTML: ((document.body && document.body.innerHTML) || "").slice(0, 4000),
      headHTML: ((document.head && document.head.innerHTML) || "").slice(0, 2500),
      doctype: document.doctype ? document.doctype.name : null,
      scripts: [...document.scripts].map(s => ({src: s.src, type: s.type})),
      links: [...document.querySelectorAll("link")].map(l => ({rel: l.rel, href: l.href})),
      styleSheets: document.styleSheets.length,
      hasPre: !!document.querySelector("pre"),
      hasTable: !!document.querySelector("table"),
      hasUl: !!document.querySelector("ul"),
      firstChildTag: document.body && document.body.firstElementChild && document.body.firstElementChild.tagName,
      meta: [...document.querySelectorAll("meta")].map(m => ({name: m.name || m.httpEquiv, content: m.content}))
    })`;

    const html = await send("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
    });

    const outer = await send("Runtime.evaluate", {
      expression: "document.documentElement.outerHTML.slice(0, 12000)",
      returnByValue: true,
    });

    const resources = await send("Page.getResourceTree").catch((e) => ({
      error: String(e),
    }));

    const nav = await send("Runtime.evaluate", {
      expression: `performance.getEntriesByType("resource").map(r => ({
        name: r.name,
        type: r.initiatorType,
        dur: Math.round(r.duration),
        transferSize: r.transferSize,
        encoded: r.encodedBodySize,
        decoded: r.decodedBodySize
      })).slice(0, 80)`,
      returnByValue: true,
    });

    // Reload once to catch network + console during load (read-only)
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    const loadPromise = new Promise((resolve) => {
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
    await loadPromise;
    await new Promise((r) => setTimeout(r, 1500));

    const htmlAfter = await send("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
    });
    const outerAfter = await send("Runtime.evaluate", {
      expression: "document.documentElement.outerHTML.slice(0, 12000)",
      returnByValue: true,
    });

    const result = {
      beforeReload: {
        html: html.result?.value,
        outerHTML: outer.result?.value,
        resourceNav: nav.result?.value,
        resourceTree: resources.frameTree
          ? {
              url: resources.frameTree.frame.url,
              resources: resources.frameTree.resources,
            }
          : resources,
      },
      afterReload: {
        html: htmlAfter.result?.value,
        outerHTML: outerAfter.result?.value,
      },
      consoleMsgs,
      exceptions,
      networkFails,
      badResponses,
      requests: requests.slice(0, 100),
    };
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error("ERR", e);
    process.exitCode = 1;
  } finally {
    ws.close();
    setTimeout(() => process.exit(process.exitCode || 0), 200);
  }
};

ws.onerror = (e) => {
  console.error("WSERR", e.message || e);
  process.exit(1);
};

setTimeout(() => {
  console.error("timeout");
  process.exit(1);
}, 30000);
