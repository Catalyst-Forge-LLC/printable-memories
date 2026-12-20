# Printable Memories

## 2026-12-20 · A millimeter behind the frame

How do you print a face small enough to fit an ornament without losing someone's chin behind the rim?

The opening measured 31 × 38 mm. The photo needed another millimeter all the way around. We rotated and cropped each portrait against the visible opening, then printed the full 33 × 40 mm oval. Staggering the middle column let nine portraits fit on a 4 × 6 inch sheet with space for scissors. A one-inch line gave the person holding the paper a way to check the printer.

The first print fit. Could someone else repeat that result at home, with a different frame and without sending away their pictures?

A browser version found all nine faces in the original test set while offline. The detector suggests a crop and the person printing makes the final call. A generated meadow portrait lets anyone try the same controls before choosing a photo. The [layout tests](src/layout.test.cjs) keep the original nine-portrait sheet as a regression case using measurements alone.

## 2026-12-20 · The first live download

Would the saved app still be the same file after it passed through the hosting service? The first download included an analytics script inserted during delivery. The [response headers](src/_headers) now ask the host to preserve the page unchanged. We verified that the live download matched the local build byte for byte, then used the generated sample to export nine cutouts after disconnecting the browser.

## 2026-12-20 · Returning to a finished print

The original photos made it all the way from the browser to a physical print. The next question was how to come back later and change a crop without starting over.

An oval alone loses the image outside its edge. The [project format](src/project.js) keeps one uncropped working image for every source and remembers the edits separately. In an offline test, four generated source images yielded nine editable portraits. A fresh browser session restored those portraits from one ZIP, including a skipped face. Could someone tell at a glance which file to keep for editing and which one to send to a printer? The save dialog and guide now explain the difference.

