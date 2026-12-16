(() => {
  "use strict";

  const MARKER = "data-blower-svn-gui";
  const VERSION = "1.0.5";
  // Skip only when this exact version already painted the page.
  if (
    document.body?.getAttribute(MARKER) === VERSION &&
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

  const ICON_UP = `<svg class="bsv-ico" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 3.5 3.5 10H7v6.5h6V10h3.5L10 3.5Z"/></svg>`;
  const ICON_DIR = `<svg class="bsv-ico" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4.2l1.3 1.5H16A1.5 1.5 0 0 1 17.5 7v7.5A1.5 1.5 0 0 1 16 16H4A1.5 1.5 0 0 1 2.5 14.5v-9Z"/></svg>`;
  const ICON_FILE = `<svg class="bsv-ico" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5.5 2.5h6l3 3V17a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Zm6 .8V6h2.6L11.5 3.3Z"/></svg>`;

  const FALLBACK_CSS = `
:root {
  --bsv-ink: #1a242c;
  --bsv-muted: #667582;
  --bsv-line: rgba(26, 36, 44, 0.1);
  --bsv-panel: #fbfcfd;
  --bsv-accent: #0f6e56;
  --bsv-accent-soft: #e5f4ef;
  --bsv-accent-ink: #0a4f3d;
  --bsv-warn: #8a5310;
  --bsv-warn-soft: #f4e7cf;
  --bsv-dir: #1c6580;
  --bsv-file: #6a737c;
  --bsv-shadow: 0 10px 28px rgba(26, 36, 44, 0.08);
  --bsv-radius: 10px;
  --bsv-font: "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  --bsv-mono: "Cascadia Mono", "Consolas", "Microsoft YaHei UI", monospace;
  --bsv-row-h: 44px;
  --bsv-row-gap: 8px;
  --bsv-ico: 18px;
}
html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  color: var(--bsv-ink);
  font: 17px/1.45 var(--bsv-font);
  background:
    radial-gradient(1100px 520px at 50% -10%, #d7ebe4 0%, transparent 58%),
    linear-gradient(180deg, #e8eef2 0%, #dce4ea 100%);
}
body.blower-svn-gui {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  box-sizing: border-box;
  min-height: 100vh;
  padding: 0.85rem clamp(0.75rem, 2.5vw, 1.75rem) 1.25rem;
}
.bsv-shell {
  width: min(1280px, 94vw);
  max-width: 100%;
  margin: 0 auto;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - 2.1rem);
}
.bsv-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.55rem;
  padding: 0 0.15rem;
}
.bsv-brand {
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
}
.bsv-brand-mark {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--bsv-accent-ink);
  background: var(--bsv-accent-soft);
  border: 1px solid rgba(15, 110, 86, 0.22);
  border-radius: 999px;
  padding: 0.18rem 0.55rem;
}
.bsv-brand-sub {
  color: var(--bsv-muted);
  font-size: 0.88rem;
}
.bsv-help {
  color: var(--bsv-accent-ink);
  text-decoration: none;
  font-size: 0.88rem;
  font-weight: 600;
  padding: 0.28rem 0.55rem;
  border-radius: 6px;
}
.bsv-help:hover { background: rgba(15, 110, 86, 0.1); }
.bsv-panel {
  background: var(--bsv-panel);
  border: 1px solid var(--bsv-line);
  border-radius: var(--bsv-radius);
  box-shadow: var(--bsv-shadow);
  overflow: hidden;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.bsv-hero {
  text-align: center;
  padding: 0.95rem 1.25rem 0.75rem;
  border-bottom: 1px solid var(--bsv-line);
  background: linear-gradient(180deg, #ffffff 0%, #f5f8fa 100%);
}
.bsv-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.35rem 0.55rem;
  margin-bottom: 0.35rem;
}
.bsv-repo {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--bsv-muted);
}
.bsv-pill {
  display: inline-flex;
  align-items: center;
  font-family: var(--bsv-mono);
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--bsv-warn);
  background: var(--bsv-warn-soft);
  border: 1px solid rgba(138, 83, 16, 0.2);
  border-radius: 999px;
  padding: 0.12rem 0.55rem;
}
.bsv-path {
  margin: 0 auto;
  max-width: 48em;
  font-size: clamp(1.25rem, 1.8vw, 1.65rem);
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
  word-break: break-word;
}
.bsv-crumbs {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.15rem 0.1rem;
  margin-top: 0.35rem;
  font-family: var(--bsv-mono);
  font-size: 0.8rem;
  color: var(--bsv-muted);
}
.bsv-crumbs span { opacity: 0.5; padding: 0 0.05rem; }
.bsv-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 1rem;
  padding: 0.55rem 1rem;
  border-bottom: 1px solid var(--bsv-line);
  background: #f3f6f8;
}
.bsv-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.bsv-stat {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--bsv-muted);
  background: rgba(26, 36, 44, 0.05);
  border-radius: 999px;
  padding: 0.2rem 0.55rem;
}
.bsv-filter {
  width: min(280px, 100%);
  position: relative;
}
.bsv-filter input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--bsv-line);
  border-radius: 8px;
  background: #fff;
  color: var(--bsv-ink);
  font: inherit;
  font-size: 0.9rem;
  padding: 0.4rem 0.65rem 0.4rem 1.85rem;
  outline: none;
}
.bsv-filter input:focus {
  border-color: rgba(15, 110, 86, 0.45);
  box-shadow: 0 0 0 2px rgba(15, 110, 86, 0.12);
}
.bsv-filter::before {
  content: "";
  position: absolute;
  left: 0.6rem;
  top: 50%;
  width: 0.7rem;
  height: 0.7rem;
  transform: translateY(-55%);
  border: 1.5px solid var(--bsv-muted);
  border-radius: 50%;
  opacity: 0.65;
  pointer-events: none;
}
.bsv-filter::after {
  content: "";
  position: absolute;
  left: 1.15rem;
  top: 58%;
  width: 0.4rem;
  height: 1.5px;
  background: var(--bsv-muted);
  transform: rotate(45deg);
  opacity: 0.65;
  pointer-events: none;
}
.bsv-list {
  list-style: none;
  margin: 0;
  padding: 0.65rem 0.9rem 0.9rem;
  columns: 2;
  column-gap: 1.35rem;
  flex: 1 1 auto;
}
.bsv-list > li {
  break-inside: avoid;
  margin: 0 0 var(--bsv-row-gap);
}
.bsv-list > li:last-child {
  margin-bottom: 0;
}
.bsv-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.35rem;
  min-height: var(--bsv-row-h);
  padding: 0 0.25rem 0 0.35rem;
  border-radius: 6px;
}
.bsv-item:hover,
.bsv-item:focus-within {
  background: var(--bsv-accent-soft);
}
.bsv-row {
  display: grid;
  grid-template-columns: var(--bsv-ico) minmax(0, 1fr);
  align-items: center;
  gap: 0.55rem;
  min-height: var(--bsv-row-h);
  height: var(--bsv-row-h);
  padding: 0 0.25rem;
  border-radius: 6px;
  text-decoration: none;
  color: inherit;
  box-sizing: border-box;
  min-width: 0;
}
.bsv-row:hover,
.bsv-row:focus-visible {
  outline: none;
}
.bsv-item[data-kind="up"] .bsv-ico { color: var(--bsv-muted); }
.bsv-item[data-kind="dir"] .bsv-ico { color: var(--bsv-dir); }
.bsv-item[data-kind="file"] .bsv-ico { color: var(--bsv-file); }
.bsv-ico {
  width: var(--bsv-ico);
  height: var(--bsv-ico);
  display: block;
  flex: 0 0 auto;
}
.bsv-name {
  font-size: 1.05rem;
  font-weight: 500;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bsv-item[data-kind="dir"] .bsv-name,
.bsv-item[data-kind="up"] .bsv-name {
  font-weight: 600;
}
.bsv-dl {
  appearance: none;
  border: 1px solid rgba(15, 110, 86, 0.28);
  background: #fff;
  color: var(--bsv-accent-ink);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 650;
  letter-spacing: 0.02em;
  padding: 0.28rem 0.55rem;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  line-height: 1.2;
}
.bsv-dl:hover:not(:disabled) {
  background: var(--bsv-accent-soft);
}
.bsv-dl:disabled {
  opacity: 0.65;
  cursor: progress;
}
.bsv-kind { display: none; }
.bsv-empty {
  padding: 1.1rem 0.9rem;
  text-align: center;
  color: var(--bsv-muted);
  font-size: 0.95rem;
}
.bsv-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.35rem 0.9rem;
  margin-top: 0.65rem;
  text-align: center;
  color: var(--bsv-muted);
  font-size: 0.78rem;
}
.bsv-footer a {
  color: var(--bsv-accent-ink);
  text-decoration: none;
  font-weight: 600;
}
.bsv-footer a:hover { text-decoration: underline; }
@media (max-width: 700px) {
  .bsv-list { columns: 1; }
  .bsv-path { font-size: 1.15rem; }
  .bsv-toolbar { justify-content: center; }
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
      .map((r) => {
        const canDl = r.kind === "file" || r.kind === "dir";
        const dl = canDl
          ? `<button type="button" class="bsv-dl" data-kind="${r.kind}" data-href="${escapeHtml(
              r.href
            )}" data-name="${escapeHtml(r.label)}" title="${
              r.kind === "dir"
                ? "Download folder as ZIP (client-side, using your session)"
                : "Force download (avoids in-browser preview)"
            }">Download</button>`
          : "";
        return `<li>
      <div class="bsv-item" data-kind="${r.kind}" data-filter="${escapeHtml(
          r.filter.toLowerCase()
        )}">
        <a class="bsv-row" href="${escapeHtml(r.href)}" title="${escapeHtml(r.label)}">
          ${r.icon}
          <span class="bsv-name">${escapeHtml(r.label)}</span>
        </a>
        ${dl}
      </div>
    </li>`;
      })
      .join("\n");

    return `
<style id="blower-svn-fallback">${FALLBACK_CSS}</style>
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

  function crc32Table() {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c >>> 0;
    }
    return table;
  }
  const CRC_TABLE = crc32Table();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function u16(n) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, n, true);
    return b;
  }
  function u32(n) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, true);
    return b;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(str);
  }

  /** Uncompressed (STORE) ZIP — enough for folder downloads without extra libs. */
  function buildStoreZip(files) {
    const parts = [];
    const central = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encodeUtf8(file.name.replace(/^\/+/, ""));
      const data = file.data;
      const crc = crc32(data);
      const local = [
        u32(0x04034b50),
        u16(20),
        u16(0x0800), // UTF-8
        u16(0), // store
        u16(0),
        u16(0),
        u32(crc),
        u32(data.length),
        u32(data.length),
        u16(nameBytes.length),
        u16(0),
        nameBytes,
        data,
      ];
      const localSize =
        30 + nameBytes.length + data.length;
      for (const p of local) parts.push(p);

      const cen = [
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(0x0800),
        u16(0),
        u16(0),
        u16(0),
        u32(crc),
        u32(data.length),
        u32(data.length),
        u16(nameBytes.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        nameBytes,
      ];
      for (const p of cen) central.push(p);
      offset += localSize;
    }

    const centralSize = central.reduce((n, p) => n + p.length, 0);
    const end = [
      u32(0x06054b50),
      u16(0),
      u16(0),
      u16(files.length),
      u16(files.length),
      u32(centralSize),
      u32(offset),
      u16(0),
    ];

    const blobs = [...parts, ...central, ...end];
    return new Blob(blobs, { type: "application/zip" });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function downloadFile(url, filename) {
    const res = await fetch(url, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    triggerBlobDownload(
      new Blob([buf], { type: "application/octet-stream" }),
      filename || "download"
    );
  }

  function parseSvnIndexXml(text) {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const index =
      doc.querySelector("index") || doc.getElementsByTagName("index")[0];
    if (!index) return { dirs: [], files: [] };
    const dirs = [];
    const files = [];
    for (const n of [...index.children]) {
      const tag = n.localName || n.tagName;
      if (tag === "dir") {
        dirs.push({
          name: n.getAttribute("name") || "",
          href: n.getAttribute("href") || "",
        });
      } else if (tag === "file") {
        files.push({
          name: n.getAttribute("name") || "",
          href: n.getAttribute("href") || "",
        });
      }
    }
    return { dirs, files };
  }

  async function collectFolderFiles(dirUrl, prefix, out, limits) {
    if (out.length >= limits.maxFiles) return;
    if (prefix.split("/").filter(Boolean).length > limits.maxDepth) return;

    const res = await fetch(dirUrl, {
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/xml, text/xml, */*" },
    });
    if (!res.ok) throw new Error(`List HTTP ${res.status} for ${dirUrl}`);
    const text = await res.text();
    if (!/<\s*svn[\s>]/i.test(text)) {
      throw new Error("Folder listing is not SVN XML (server has no zip endpoint)");
    }
    const { dirs, files } = parseSvnIndexXml(text);
    for (const f of files) {
      if (out.length >= limits.maxFiles) break;
      const fileUrl = new URL(f.href || f.name, dirUrl).href;
      const fileRes = await fetch(fileUrl, {
        credentials: "include",
        cache: "no-store",
      });
      if (!fileRes.ok) continue;
      const data = new Uint8Array(await fileRes.arrayBuffer());
      out.push({
        name: `${prefix}${f.name}`,
        data,
      });
    }
    for (const d of dirs) {
      if (out.length >= limits.maxFiles) break;
      const childUrl = new URL(d.href || `${d.name}/`, dirUrl).href;
      await collectFolderFiles(
        childUrl,
        `${prefix}${d.name}/`,
        out,
        limits
      );
    }
  }

  async function downloadFolderAsZip(url, folderName) {
    const files = [];
    await collectFolderFiles(url.endsWith("/") ? url : `${url}/`, "", files, {
      maxFiles: 400,
      maxDepth: 8,
    });
    if (!files.length) throw new Error("Folder is empty or could not be listed");
    const zipName = `${(folderName || "folder").replace(/[\\/:*?"<>|]/g, "_")}.zip`;
    triggerBlobDownload(buildStoreZip(files), zipName);
    return files.length;
  }

  function wireDownloads() {
    const list = document.getElementById("bsv-list");
    if (!list) return;
    list.addEventListener("click", async (ev) => {
      const btn = ev.target.closest?.(".bsv-dl");
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (btn.disabled) return;

      const kind = btn.getAttribute("data-kind");
      const href = btn.getAttribute("data-href");
      const name = btn.getAttribute("data-name") || "download";
      if (!href) return;

      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = kind === "dir" ? "Zipping…" : "Saving…";
      try {
        if (kind === "file") {
          await downloadFile(href, name);
          btn.textContent = "Saved";
        } else if (kind === "dir") {
          const n = await downloadFolderAsZip(href, name);
          btn.textContent = `ZIP (${n})`;
        }
      } catch (err) {
        console.error(err);
        btn.textContent = "Failed";
        btn.title = String(err && err.message ? err.message : err);
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = label;
        }, 1600);
      }
    });
  }

  function wireFilter() {
    const input = document.getElementById("bsv-filter");
    const list = document.getElementById("bsv-list");
    const empty = document.getElementById("bsv-empty");
    if (!input || !list) return;

    const apply = () => {
      const q = input.value.trim().toLowerCase();
      let visible = 0;
      for (const item of list.querySelectorAll(".bsv-item")) {
        const hay = item.getAttribute("data-filter") || "";
        const show = !q || hay.includes(q);
        item.parentElement.hidden = !show;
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
    const XHTML = "http://www.w3.org/1999/xhtml";

    // Do not load host svnindex.css — it fights the redesigned overlay.
    document.querySelectorAll('link[data-blower-svn="css"]').forEach((n) => n.remove());
    document.querySelectorAll("style#xml-viewer-style").forEach((n) => n.remove());
    // Remove stale copies; fresh CSS is imported with the body fragment.
    document.querySelectorAll("style#blower-svn-fallback").forEach((n) => n.remove());

    if (!document.querySelector('link[data-blower-svn="icon"]')) {
      const icon = document.createElementNS
        ? document.createElementNS(XHTML, "link")
        : document.createElement("link");
      icon.setAttribute("data-blower-svn", "icon");
      icon.setAttribute("rel", "icon");
      icon.setAttribute("href", `${origin}/favicon.ico`);
      head.appendChild(icon);
    }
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

    body.setAttribute(MARKER, VERSION);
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
    wireDownloads();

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
