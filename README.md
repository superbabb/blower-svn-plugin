# blower-svn-plugin

Chrome / Edge **MV3** extension that turns VisualSVN (and Apache `mod_dav_svn`) XML directory listings into a graphical page.

Chromium removed client-side XSLT, so pages that rely on `<?xml-stylesheet href="/svnindex.xsl"?>` only show the built-in XML viewer. This extension parses the SVN index XML in the tab and renders a directory UI (loads the server’s `/svnindex.css` when available).

## Install

1. Open `edge://extensions` or `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** and select the `extension/` folder  
   — or unpack `dist/blower-svn-gui-1.0.2.zip` and load that folder
4. Reload the VisualSVN tab (or click the extension’s refresh if already loaded)

## Package

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
Compress-Archive -Path extension\* -DestinationPath dist\blower-svn-gui-1.0.2.zip -Force
```

Built zips under `dist/` and unpacked `blower-svn-gui-*/` folders are gitignored.

## Constraint

The extension never modifies files on the SVN server or working copy; it only transforms the already-loaded page in the browser.
