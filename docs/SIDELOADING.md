# Sideloading

md-formatter is not in a web store. You load it from a folder. These steps work in Chrome and Brave on Linux, macOS and Windows.

## Install

1. Download the zip and `SHA256SUMS` from the GitHub Release into the same folder.
2. Check the zip.
   - Linux: `sha256sum -c SHA256SUMS`
   - macOS: `shasum -a 256 -c SHA256SUMS`
   - Windows (PowerShell): `(Get-FileHash md-formatter-*.zip).Hash` and compare it with the line in `SHA256SUMS`.
3. Unzip into a permanent folder, for example `~/extensions/md-formatter` or `C:\extensions\md-formatter`. If you move or delete the folder, the extension stops working.
4. Open `chrome://extensions` in Chrome, or `brave://extensions` in Brave.
5. Turn on Developer mode (top right).
6. Choose Load unpacked and select the folder that holds `manifest.json`.
7. Pin the toolbar icon. It turns blue on addresses that look like Markdown files and is how you allow a site.

## Render local files

1. On the extensions page, open Details for md-formatter.
2. Turn on "Allow access to file URLs".
3. Open a `.md` file with a `file://` address. It shows rendered.

If the switch is off, the settings page tells you so.

## Allow a website

The extension reads no website until you allow it.

From the page itself (easiest):

1. Open a link to a `.md` file. The toolbar icon turns blue.
2. Click the icon and press **Allow** for the site, then confirm the browser prompt. The page reloads rendered, and so will later files from that site. **Render once** renders only this tab and saves nothing.

From the settings:

1. Click the toolbar icon, then Settings.
2. Under Websites, type the site, for example `s3.example.com`. You can also paste a full link to a file. A site typed without `http://` is allowed over https (except `localhost` and `127.x.x.x`, which use http). A leading `*.` covers subdomains, such as `*.example.com`; `*.com` is refused.
3. Press Allow and confirm the browser prompt.
4. Open a link to a `.md` file on that site. It shows rendered.

Presigned links with a query string, such as S3 share links, work.

S3 presigned links: a link served as `text/markdown` or `text/plain` is shown inline, so it renders. The content type is whatever the file was uploaded with; `binary/octet-stream` downloads instead. If a server sends `Content-Disposition: attachment`, the browser downloads the file and the extension cannot act. Use the viewer: open the settings page, choose "Open a file", and pick the downloaded file.

To stop rendering a site, remove it in the same list. Its pages go back to plain text.

## Update

Unpacked extensions do not update themselves.

1. Download and check the new zip.
2. Replace the contents of your folder with the new files. Keep the same folder path.
3. On the extensions page, click Reload on md-formatter.

Your settings and allowed sites stay. They are registered again on reload.

## Check that nothing leaves the browser

1. Open a rendered file.
2. Open DevTools (F12) and choose the Network tab.
3. Reload the page.
4. You should see the document itself, plus the browser's own `/favicon.ico` request on websites. With remote images off, there are no others. Bundled fonts, if you chose one, come from the extension, not the network.

## Uninstall

On the extensions page, choose Remove on md-formatter. This deletes its `storage.local` data, which holds your settings. You can then delete the folder.
