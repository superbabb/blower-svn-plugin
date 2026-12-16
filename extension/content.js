(() => {
  "use strict";

  const MARKER = "data-blower-svn-gui";
  // Skip only when this redesigned overlay is already on the page.
  if (
    document.body?.getAttribute(MARKER) === "1" &&
    document.querySelector(".bsv-shell")
  ) {
    return;
  }

  function findSvnRoot(fromDoc = document) {
    const viewer =
      fromDoc.getElementById?.("webkit-xml-viewer-source-xml") ||
      document.getElementById("webkit-xml-viewer-source-xml");
    if (viewer) {
      const svn =
        viewer.querySelector("svn") || viewer.getElementsByTagName("svn")[0];
      if (svn) return svn;
    }

    const contentType = fromDoc.contentType || document.contentType;
    if (contentType && /xml/i.test(contentType)) {
      const svn =
        fromDoc.querySelector?.("svn") ||
        fromDoc.getElementsByTagName("svn")[0];
      if (svn) return svn;
    }

    const raw = fromDoc.documentElement?.outerHTML || "";
    if (/<\s*svn[\s>]/i.test(raw) && /<\s*index[\s>]/i.test(raw)) {
      try {
        const parsed = new DOMParser().parseFromString(
          new XMLSerializer().serializeToString(fromDoc),
          "application/xml"
        );
        return parsed.getElementsByTagName("svn")[0] || null;
      } catch {
        return null;
      }
    }
    return null;
  }

  async function fetchSvnRoot() {
    try {
      const res = await fetch(location.href, {
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/xml, text/xml, */*" },
      });
      if (!res.ok) return null;
      const text = await res.text();
      if (!/<\s*svn[\s>]/i.test(text)) return null;
      const parsed = new DOMParser().parseFromString(text, "application/xml");
      return parsed.getElementsByTagName("svn")[0] || null;
    } catch {
      return null;
    }
  }

  function attrs(el) {
    const out = {};
    if (!el || !el.attributes) return out;
    for (const a of el.attributes) out[a.name] = a.value;
    return out;
  }

  function parseListing(svnEl) {
    const svn = attrs(svnEl);
    const indexEl =
      svnEl.querySelector("index") || svnEl.getElementsByTagName("index")[0];
    if (!indexEl) return null;
    const index = attrs(indexEl);

    const children = [...indexEl.children];
    const updir = children
      .filter((n) => n.localName === "updir" || n.tagName === "updir")
      .map((n) => ({ href: n.getAttribute("href") || "../" }));
    const dirs = children
      .filter((n) => n.localName === "dir" || n.tagName === "dir")
      .map((n) => ({
        name: n.getAttribute("name") || "",
        href: n.getAttribute("href") || "",
      }));
    const files = children
      .filter((n) => n.localName === "file" || n.tagName === "file")
      .map((n) => ({
        name: n.getAttribute("name") || "",
        href: n.getAttribute("href") || "",
      }));

    return { svn, index, updir, dirs, files };
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildTitle(listing) {
    const { index } = listing;
    const parts = [];
    if (index.base) parts.push(`${index.base}: `);
    parts.push(index.path || location.pathname);
    parts.push(" · VisualSVN");
    return parts.join("");
  }

  function pathSegments(path) {
    const raw = (path || "/").replace(/\/+$/, "") || "";
    const parts = raw.split("/").filter(Boolean);
    return parts;
  }

  function absUrl(href) {
    try {
      return new URL(href, location.href).href;
    } catch {
      return href;
    }
  }

  const ICON_UP = `<svg class="bsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 3.5 3.5 10H7v6.5h6V10h3.5L10 3.5Z"/></svg>`;
  const ICON_DIR = `<svg class="bsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4.2l1.3 1.5H16A1.5 1.5 0 0 1 17.5 7v7.5A1.5 1.5 0 0 1 16 16H4A1.5 1.5 0 0 1 2.5 14.5v-9Z"/></svg>`;
  const ICON_FILE = `<svg class="bsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5.5 2.5h6l3 3V17a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Zm6 .8V6h2.6L11.5 3.3Z"/></svg>`;

  const FALLBACK_CSS = `
:root {
  --bsv-ink: #152029;
  --bsv-muted: #5a6b78;
  --bsv-line: rgba(21, 32, 41, 0.1);
  --bsv-panel: rgba(255, 252, 248, 0.92);
  --bsv-panel-solid: #fffdf9;
  --bsv-accent: #0f6e56;
  --bsv-accent-soft: #d7efe6;
  --bsv-accent-ink: #0a4f3d;
  --bsv-warn: #9a5b12;
  --bsv-warn-soft: #f3e2c4;
  --bsv-dir: #1f6f8b;
  --bsv-file: #6b7280;
  --bsv-shadow: 0 18px 50px rgba(21, 32, 41, 0.12);
  --bsv-radius: 14px;
  --bsv-font: "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  --bsv-mono: "Cascadia Mono", "Consolas", "Microsoft YaHei UI", monospace;
}
html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  color: var(--bsv-ink);
  font: 15px/1.45 var(--bsv-font);
  background:
    radial-gradient(1200px 600px at 12% -10%, #c9e7df 0%, transparent 55%),
    radial-gradient(900px 500px at 100% 0%, #ead7b8 0%, transparent 45%),
    linear-gradient(165deg, #edf2f4 0%, #d9e2e8 48%, #cfd8df 100%);
}
body.blower-svn-gui {
  padding: 0 0 3rem;
}
.bsv-shell {
  max-width: 920px;
  margin: 0 auto;
  padding: 1.25rem 1.1rem 0;
}
.bsv-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
}
.bsv-brand {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  letter-spacing: 0.02em;
}
.bsv-brand-mark {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--bsv-accent-ink);
  background: var(--bsv-accent-soft);
  border: 1px solid rgba(15, 110, 86, 0.25);
  border-radius: 999px;
  padding: 0.22rem 0.65rem;
}
.bsv-brand-sub {
  color: var(--bsv-muted);
  font-size: 0.85rem;
}
.bsv-help {
  color: var(--bsv-accent-ink);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 600;
  padding: 0.35rem 0.7rem;
  border-radius: 8px;
}
.bsv-help:hover {
  background: rgba(15, 110, 86, 0.1);
}
.bsv-panel {
  background: var(--bsv-panel);
  backdrop-filter: blur(10px);
  border: 1px solid var(--bsv-line);
  border-radius: var(--bsv-radius);
  box-shadow: var(--bsv-shadow);
  overflow: hidden;
}
.bsv-hero {
  padding: 1.35rem 1.4rem 1.15rem;
  border-bottom: 1px solid var(--bsv-line);
  background:
    linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 100%);
}
.bsv-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.65rem;
  margin-bottom: 0.55rem;
}
.bsv-repo {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--bsv-muted);
}
.bsv-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-family: var(--bsv-mono);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--bsv-warn);
  background: var(--bsv-warn-soft);
  border: 1px solid rgba(154, 91, 18, 0.22);
  border-radius: 999px;
  padding: 0.18rem 0.6rem;
}
.bsv-path {
  margin: 0;
  font-size: clamp(1.35rem, 2.4vw, 1.85rem);
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.2;
  word-break: break-word;
}
.bsv-crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.15rem;
  margin-top: 0.65rem;
  font-family: var(--bsv-mono);
  font-size: 0.78rem;
  color: var(--bsv-muted);
}
.bsv-crumbs span {
  opacity: 0.55;
  padding: 0 0.1rem;
}
.bsv-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.85rem 1.15rem;
  border-bottom: 1px solid var(--bsv-line);
  background: rgba(255,255,255,0.45);
}
.bsv-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.bsv-stat {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--bsv-muted);
  background: rgba(21, 32, 41, 0.05);
  border-radius: 999px;
  padding: 0.28rem 0.65rem;
}
.bsv-filter {
  flex: 1 1 220px;
  max-width: 280px;
  position: relative;
}
.bsv-filter input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--bsv-line);
  border-radius: 10px;
  background: var(--bsv-panel-solid);
  color: var(--bsv-ink);
  font: inherit;
  font-size: 0.9rem;
  padding: 0.55rem 0.8rem 0.55rem 2.1rem;
  outline: none;
}
.bsv-filter input:focus {
  border-color: rgba(15, 110, 86, 0.45);
  box-shadow: 0 0 0 3px rgba(15, 110, 86, 0.15);
}
.bsv-filter::before {
  content: "";
  position: absolute;
  left: 0.75rem;
  top: 50%;
  width: 0.85rem;
  height: 0.85rem;
  transform: translateY(-55%);
  border: 2px solid var(--bsv-muted);
  border-radius: 50%;
  opacity: 0.7;
  pointer-events: none;
}
.bsv-filter::after {
  content: "";
  position: absolute;
  left: 1.45rem;
  top: 58%;
  width: 0.45rem;
  height: 2px;
  background: var(--bsv-muted);
  transform: rotate(45deg);
  opacity: 0.7;
  pointer-events: none;
}
.bsv-list {
  list-style: none;
  margin: 0;
  padding: 0.35rem 0.45rem 0.55rem;
}
.bsv-row {
  display: grid;
  grid-template-columns: 2rem 1fr auto;
  align-items: center;
  gap: 0.55rem;
  min-height: 2.55rem;
  padding: 0.15rem 0.45rem;
  border-radius: 10px;
  text-decoration: none;
  color: inherit;
  transition: background 120ms ease, transform 120ms ease;
}
.bsv-row:hover,
.bsv-row:focus-visible {
  background: var(--bsv-accent-soft);
  outline: none;
}
.bsv-row[data-kind="up"] .bsv-ico { color: var(--bsv-muted); }
.bsv-row[data-kind="dir"] .bsv-ico { color: var(--bsv-dir); }
.bsv-row[data-kind="file"] .bsv-ico { color: var(--bsv-file); }
.bsv-ico {
  width: 1.25rem;
  height: 1.25rem;
  display: block;
}
.bsv-name {
  font-weight: 560;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bsv-row[data-kind="dir"] .bsv-name,
.bsv-row[data-kind="up"] .bsv-name {
  font-weight: 650;
}
.bsv-kind {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bsv-muted);
  opacity: 0.85;
}
.bsv-empty {
  padding: 1.5rem 1.2rem;
  text-align: center;
  color: var(--bsv-muted);
  font-size: 0.95rem;
}
.bsv-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin: 1rem 0.15rem 0;
  color: var(--bsv-muted);
  font-size: 0.78rem;
}
.bsv-footer a {
  color: var(--bsv-accent-ink);
  text-decoration: none;
  font-weight: 600;
}
.bsv-footer a:hover { text-decoration: underline; }
@media (max-width: 560px) {
  .bsv-shell { padding: 0.85rem 0.7rem 0; }
  .bsv-hero { padding: 1.1rem 1rem 1rem; }
  .bsv-filter { max-width: none; }
}
`;

  function buildCrumbs(path) {
    const segs = pathSegments(path);
    if (!segs.length) return `<span>/</span>`;
    const bits = [`<span>/</span>`];
    segs.forEach((seg, i) => {
      bits.push(`<strong>${escapeHtml(seg)}</strong>`);
      if (i < segs.length - 1) bits.push(`<span>/</span>`);
    });
    return bits.join("");
  }

  function buildRows(listing) {
    const rows = [];
    for (const u of listing.updir) {
      rows.push({
        kind: "up",
        href: absUrl(u.href),
        label: "Parent directory",
        kindLabel: "Up",
        icon: ICON_UP,
        filter: "..",
      });
    }
    for (const d of listing.dirs) {
      rows.push({
        kind: "dir",
        href: absUrl(d.href),
        label: d.name,
        kindLabel: "Folder",
        icon: ICON_DIR,
        filter: d.name,
      });
    }
    for (const f of listing.files) {
      rows.push({
        kind: "file",
        href: absUrl(f.href),
        label: f.name,
        kindLabel: "File",
        icon: ICON_FILE,
        filter: f.name,
      });
    }
    return rows;
  }

  function buildBodyHtml(listing) {
    const svnHref = listing.svn.href || "http://subversion.apache.org/";
    const path = listing.index.path || location.pathname;
    const base = listing.index.base || "repository";
    const rev = listing.index.rev || "—";
    const rows = buildRows(listing);
    const dirCount = listing.dirs.length;
    const fileCount = listing.files.length;

    const listHtml = rows
      .map(
        (r) => `<li>
      <a class="bsv-row" data-kind="${r.kind}" data-filter="${escapeHtml(
          r.filter.toLowerCase()
        )}" href="${escapeHtml(r.href)}">
        ${r.icon}
        <span class="bsv-name">${escapeHtml(r.label)}</span>
        <span class="bsv-kind">${escapeHtml(r.kindLabel)}</span>
      </a>
    </li>`
      )
      .join("\n");

    return `
<div class="bsv-shell">
  <div class="bsv-top">
    <div class="bsv-brand">
      <span class="bsv-brand-mark">Blower</span>
      <span class="bsv-brand-sub">SVN directory view</span>
    </div>
    <a class="bsv-help" href="http://www.visualsvn.com/server/doc/" target="_blank" rel="noopener noreferrer">Help</a>
  </div>

  <div class="bsv-panel">
    <header class="bsv-hero">
      <div class="bsv-kicker">
        <span class="bsv-repo">${escapeHtml(base)}</span>
        <span class="bsv-pill">r${escapeHtml(String(rev))}</span>
      </div>
      <h1 class="bsv-path">${escapeHtml(path)}</h1>
      <div class="bsv-crumbs">${buildCrumbs(path)}</div>
    </header>

    <div class="bsv-toolbar">
      <div class="bsv-stats">
        <span class="bsv-stat">${dirCount} folder${dirCount === 1 ? "" : "s"}</span>
        <span class="bsv-stat">${fileCount} file${fileCount === 1 ? "" : "s"}</span>
      </div>
      <label class="bsv-filter" aria-label="Filter entries">
        <input type="search" id="bsv-filter" placeholder="Filter folders and files" autocomplete="off" spellcheck="false" />
      </label>
    </div>

    <ul class="bsv-list" id="bsv-list">
      ${listHtml}
    </ul>
    <div class="bsv-empty" id="bsv-empty" hidden>No entries match this filter.</div>
  </div>

  <footer class="bsv-footer">
    <span>
      <a href="http://www.visualsvn.com/server/" target="_blank" rel="noopener noreferrer">VisualSVN Server</a>
      · powered by
      <a href="${escapeHtml(svnHref)}" target="_blank" rel="noopener noreferrer">Subversion</a>
    </span>
    <span>Chromium XSLT workaround · Blower SVN GUI</span>
  </footer>
</div>`;
  }

  function wireFilter() {
    const input = document.getElementById("bsv-filter");
    const list = document.getElementById("bsv-list");
    const empty = document.getElementById("bsv-empty");
    if (!input || !list) return;

    const apply = () => {
      const q = input.value.trim().toLowerCase();
      let visible = 0;
      for (const row of list.querySelectorAll(".bsv-row")) {
        const hay = row.getAttribute("data-filter") || "";
        const show = !q || hay.includes(q);
        row.parentElement.hidden = !show;
        if (show) visible += 1;
      }
      if (empty) empty.hidden = visible > 0;
    };

    input.addEventListener("input", apply);
  }

  function ensureHeadAssets() {
    const head =
      document.head ||
      document.getElementsByTagName("head")[0] ||
      document.documentElement;
    const origin = location.origin;

    // Do not load host svnindex.css — it fights the redesigned overlay.
    document.querySelectorAll('link[data-blower-svn="css"]').forEach((n) => n.remove());

    let style = document.getElementById("blower-svn-fallback");
    if (!style) {
      style = document.createElement("style");
      style.id = "blower-svn-fallback";
      head.appendChild(style);
    }
    style.textContent = FALLBACK_CSS;

    if (!document.querySelector('link[data-blower-svn="icon"]')) {
      const icon = document.createElement("link");
      icon.setAttribute("data-blower-svn", "icon");
      icon.rel = "icon";
      icon.href = `${origin}/favicon.ico`;
      head.appendChild(icon);
    }

    document.querySelectorAll("style#xml-viewer-style").forEach((n) => n.remove());
  }

  function render(listing) {
    ensureHeadAssets();
    try {
      document.title = buildTitle(listing);
    } catch {
      /* ignore */
    }

    let body = document.body || document.getElementsByTagName("body")[0];
    if (!body) {
      body = document.createElement("body");
      document.documentElement.appendChild(body);
    }

    body.setAttribute(MARKER, "1");
    body.setAttribute("class", "blower-svn-gui");

    // XML documents reject HTML5 innerHTML (void tags, etc.). Parse as HTML and import.
    const parsed = new DOMParser().parseFromString(
      `<!DOCTYPE html><body>${buildBodyHtml(listing)}</body>`,
      "text/html"
    );
    while (body.firstChild) body.removeChild(body.firstChild);
    for (const child of [...parsed.body.childNodes]) {
      body.appendChild(document.importNode(child, true));
    }
    wireFilter();

    document
      .querySelectorAll(
        "#webkit-xml-viewer-source-xml, style#xml-viewer-style, div.pretty-print"
      )
      .forEach((n) => {
        if (!body.contains(n)) n.remove();
      });
  }

  (async () => {
    let svnRoot = findSvnRoot();
    // Older Blower builds (or a failed early inject) may have wiped the XML viewer;
    // re-fetch the listing over the already-authenticated session.
    if (!svnRoot) svnRoot = await fetchSvnRoot();
    if (!svnRoot) return;
    const listing = parseListing(svnRoot);
    if (!listing) return;
    render(listing);
  })();
})();
