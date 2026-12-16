(() => {
  "use strict";

  const MARKER = "data-blower-svn-gui";
  if (document.body?.getAttribute(MARKER) === "1") return;

  function findSvnRoot() {
    const viewer = document.getElementById("webkit-xml-viewer-source-xml");
    if (viewer) {
      const svn = viewer.querySelector("svn") || viewer.getElementsByTagName("svn")[0];
      if (svn) return svn;
    }

    if (document.contentType && /xml/i.test(document.contentType)) {
      const svn =
        document.querySelector("svn") ||
        document.getElementsByTagName("svn")[0];
      if (svn) return svn;
    }

    // Raw XML fallback: parse page text if Chromium has not wrapped it yet.
    const raw = document.documentElement?.outerHTML || "";
    if (/<\s*svn[\s>]/i.test(raw) && /<\s*index[\s>]/i.test(raw)) {
      try {
        const doc = new DOMParser().parseFromString(
          new XMLSerializer().serializeToString(document),
          "application/xml"
        );
        return doc.getElementsByTagName("svn")[0] || null;
      } catch {
        return null;
      }
    }
    return null;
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
    parts.push(" - VisualSVN Server");
    return parts.join("");
  }

  function buildRevLine(listing) {
    const { index } = listing;
    const bits = [];
    if (index.name) bits.push(index.name);
    if (index.base) {
      bits.push(bits.length ? `: ${index.base}` : index.base);
    }
    let text = bits.join("");
    if (index.rev) {
      text += (text ? " — " : "") + `Revision ${index.rev}`;
    }
    text += (text ? ": " : "") + (index.path || location.pathname);
    return text;
  }

  function row(kind, href, label, iconSrc) {
    const safeHref = escapeHtml(href);
    const safeLabel = escapeHtml(label);
    const icon = iconSrc
      ? `<img class="blower-icon" src="${escapeHtml(iconSrc)}" alt="" width="16" height="16" />`
      : `<span class="blower-icon blower-icon-${kind}" aria-hidden="true"></span>`;
    return `<div class="${kind}"><a href="${safeHref}">${icon}<span class="blower-name">${safeLabel}</span></a></div>`;
  }

  const FALLBACK_CSS = `
html, body { margin: 0; padding: 0; font: 14px/1.45 Segoe UI, system-ui, sans-serif; color: #1a1a1a; background: #f7f7f5; }
body.blower-svn-gui { padding: 0 0 2rem; }
.header { display: flex; justify-content: flex-end; padding: 10px 18px; background: #2b579a; }
.header a { color: #fff; text-decoration: none; font-size: 13px; }
.header a:hover { text-decoration: underline; }
.svn { max-width: 960px; margin: 1.25rem auto; padding: 0 18px; }
.rev { font-size: 1.05rem; font-weight: 600; margin-bottom: 1rem; color: #243447; word-break: break-all; }
.dir, .file { margin: 0.15rem 0; }
.dir a, .file a { display: inline-flex; align-items: center; gap: 0.45rem; color: #0b57d0; text-decoration: none; padding: 0.28rem 0.4rem; border-radius: 4px; }
.dir a:hover, .file a:hover { background: #e8f0fe; }
.blower-icon { width: 16px; height: 16px; flex: 0 0 auto; object-fit: contain; }
.blower-icon-dir, .blower-icon-file { display: inline-block; width: 16px; height: 16px; border-radius: 2px; }
.blower-icon-dir { background: #f4b400; }
.blower-icon-file { background: #9aa0a6; }
.footer { max-width: 960px; margin: 2rem auto 0; padding: 0 18px; color: #5f6368; font-size: 12px; }
.footer a { color: #0b57d0; }
.blower-badge { display: inline-block; margin-left: 0.5rem; font-size: 11px; color: #5f6368; }
`;

  function absUrl(href) {
    try {
      return new URL(href, location.href).href;
    } catch {
      return href;
    }
  }

  function buildBodyHtml(listing) {
    const origin = location.origin;
    const dirIcon = `${origin}/dir.png`;
    const fileIcon = `${origin}/file.png`;
    const svnHref = listing.svn.href || "http://subversion.apache.org/";

    const rows = [];
    for (const u of listing.updir) {
      rows.push(row("dir", absUrl(u.href), "..", dirIcon));
    }
    for (const d of listing.dirs) {
      rows.push(row("dir", absUrl(d.href), `${d.name}/`, dirIcon));
    }
    for (const f of listing.files) {
      rows.push(row("file", absUrl(f.href), f.name, fileIcon));
    }

    return `
  <div class="header">
    <a href="http://www.visualsvn.com/server/doc/" target="_blank" rel="noopener noreferrer">Help</a>
  </div>
  <div class="svn">
    <div class="rev">${escapeHtml(buildRevLine(listing))}<span class="blower-badge">via Blower SVN GUI</span></div>
    ${rows.join("\n")}
  </div>
  <div class="footer">
    <a href="http://www.visualsvn.com/server/" target="_blank" rel="noopener noreferrer">VisualSVN Server</a>
    powered by
    <a href="${escapeHtml(svnHref)}" target="_blank" rel="noopener noreferrer">Subversion</a>
  </div>`;
  }

  function ensureHeadAssets() {
    const head =
      document.head ||
      document.getElementsByTagName("head")[0] ||
      document.documentElement;
    const origin = location.origin;

    if (!document.querySelector('link[data-blower-svn="css"]')) {
      const link = document.createElement("link");
      link.setAttribute("data-blower-svn", "css");
      link.rel = "stylesheet";
      link.type = "text/css";
      link.href = `${origin}/svnindex.css`;
      head.appendChild(link);
    }

    if (!document.getElementById("blower-svn-fallback")) {
      const style = document.createElement("style");
      style.id = "blower-svn-fallback";
      style.textContent = FALLBACK_CSS;
      head.appendChild(style);
    }

    if (!document.querySelector('link[data-blower-svn="icon"]')) {
      const icon = document.createElement("link");
      icon.setAttribute("data-blower-svn", "icon");
      icon.rel = "icon";
      icon.href = `${origin}/favicon.ico`;
      head.appendChild(icon);
    }
  }

  function render(listing) {
    // XML documents reject document.open()/write(); mutate the viewer DOM in place.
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
    body.className = "blower-svn-gui";
    body.innerHTML = buildBodyHtml(listing);

    // Drop Chromium XML-viewer chrome that may live outside body.
    document
      .querySelectorAll(
        "#webkit-xml-viewer-source-xml, style#xml-viewer-style, div.pretty-print"
      )
      .forEach((n) => {
        if (!body.contains(n)) n.remove();
      });
  }

  const svnRoot = findSvnRoot();
  if (!svnRoot) return;
  const listing = parseListing(svnRoot);
  if (!listing) return;
  render(listing);
})();
