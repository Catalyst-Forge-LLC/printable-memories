# Printable Memories

**Tiny frames. Big memories.**

Another fine free tool made by [Catalyst Forge](https://www.catalystforge.com/).

[Open Printable Memories](https://printablememories.app/) and choose **Try a sample** or **Choose photos**. To use it without a connection, choose **Save offline app** at the bottom of the page and open the downloaded HTML in a browser.

[Read how an ornament led to Printable Memories](ORIGIN-JOURNAL.md).

## Make a print

1. Choose photos or try the sample. The detector suggests one crop per face. Review all portraits, remove extras, and use **Add another crop** for faces it misses or a different subject.
2. Choose an oval, circle or rectangle. Enter the visible opening and the amount hidden behind each edge. These settings apply to the whole batch. The initial 31 × 38 mm opening plus 1 mm along every edge gives a 33 × 40 mm cutout.
3. Drag to position the photo. Use the sliders to straighten and zoom. The portrait also supports pinch, wheel, arrow keys, Shift with arrow keys for larger moves, and plus or minus. **View in frame** hides the overlap. Reset returns to the original suggested crop.
4. Set the copies per portrait, open **Print sheet**, then choose paper, orientation and margins. To adjust a portrait, select it directly on the sheet. Save a PDF of all sheets or a JPEG of the sheet currently shown.
5. Choose the matching paper in the print dialog. Print the PDF at **Actual Size (100%)** with fitting and automatic borderless enlargement off. Verify the one-inch scale mark when present, or measure a test cutout. Widen margins if your printer clips the edges. Cut on the outlines.

## Privacy and limits

The complete app, fonts, sample and face detector are embedded. The site needs no account, API keys, analytics or server code. All photo decoding and face detection happen on the device. The editor keeps its state in memory until the user reloads, closes or resets the page. It does not persist photos or edits in browser storage. Exported files remain wherever the user saves them. External links to Catalyst Forge open on request.

JPEG, PNG and WebP are the primary inputs. Browser-supported AVIF and BMP files also work. Convert HEIC to JPEG first. Canvas decoding limits the working image to a 4,096 pixel longest side and 12.5 megapixels. Several large photos can consume substantial memory on phones. Face detection and rotation are suggestions. Profiles, extreme angles and distant faces may need manual framing. Printing cannot recover detail missing from the source.

## Development

All runtime dependencies are included. Rebuild from the package root with Node 18 or later.

```sh
node src/build.cjs ../dist/index.html
node --test src/layout.test.cjs
```

The output path is relative to `src/`. No npm install is required.

- `src/template.html`, `src/style.css`, `src/mark.svg` and `src/app.js` contain the interface, interactions and crop math.
- `src/face/detector.js` is a standalone JavaScript implementation with the embedded YuNet March 2023 model. Its original model URL, hash and notice are included. The model is a local face detector. It does not identify individuals.
- `src/layout.js` calculates sheet positions in millimeters using regular and staggered layouts. It looks for a clear scale bar area and can distribute a partial batch across the same number of sheets to preserve the bar. It never reduces the requested sizes to fit more images.
- `src/export.js` shares preview and print geometry. It writes cut paths, masked portraits and print-size preferences to PDF. A 4 × 6 inch JPEG contains 2,540 × 3,810 pixels at 635 ppi. Larger formats normally use 300 ppi.
- `src/vendor/` includes the bundled pdf-lib 1.17.1 browser library, Lucide icons, Newsreader and Inter fonts, the Catalyst Forge mark and the generated demo. Third-party notices also appear under **Privacy & credits**.

## Hosting

The deployable folder is `dist/` only. It contains a self-contained HTML file and a Cloudflare `_headers` policy. The policy prevents automatic script insertion so the downloaded offline copy matches the local build. The page does not request remote fonts, models or scripts. **Save offline app** appears when hosted over HTTP or HTTPS. It downloads the same static file without the user's photo session. The app works with no network connection once that file is saved.

The demo uses an AI-generated photograph of a child in a meadow. Keep personal photos and test printouts outside the repository.

### Cloudflare

The production target is an assets-only Worker named `printable-memories`. Its custom domain is `printablememories.app`. The build and layout tests work independently of Cloudflare.

Use Node 22.18+ and a Cloudflare CLI session with access to the domain for deployments. `npm run ship:check` runs the layout tests, builds the page and performs a dry run. `npm run ship` repeats those checks and deploys the resulting build. Keep the output folder limited to `index.html` and `_headers`.

