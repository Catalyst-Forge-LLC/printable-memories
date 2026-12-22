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

## 2026-12-20 · A wallet needs a different crop

Making a wallet print meant scrolling past the editor to change the ornament dimensions, then zooming back out. The size changed, but the app still tried to fill the opening with a face. On a phone the first sample started at 231% zoom and still used 175% after switching to a 2 × 3 inch wallet.

We moved “What are you making?” ahead of photo selection. Wallet now suggests a portrait, and the same sample starts at 124% with room for shoulders. The three sample photos yielded five individual prints with Portrait and three with Together. The [framing tests](src/framing.test.cjs) also check the original ornament and a group near the edge of an oval. Can people tell when to use Wider for more surroundings and when to use Full photo to preserve every edge?

## 2026-12-20 · Two ways to hold a wallet photo

A portrait of one person and a wider group shot can belong on the same sheet. Sharing the dimensions had also made every print face the same way. We separated the orientation of each crop from the direction the printer feeds the paper.

In a sample PDF on 4 × 6 inch paper, the two cuts measured 2 × 3 and 3 × 2 inches. At the larger wallet size, turning one finished print sideways fit the pair without shrinking either one. The [layout tests](src/layout.test.cjs) check both cases. Downloading the variations also made it useful to give each file its own name. A dated suffix lets the print maker keep several tries and reopen the project without accumulating codes in its name.

## 2026-12-20 · Which white space belongs in the print?

The next wallet sheet raised two questions at once. Could the app leave less empty space around a group, and could someone deliberately add a white border? A tall photo can contain a wide row of faces. [Framing](src/framing.js) now tries both directions before choosing how to show the group. A border reserves room inside the cut before that comparison.

Light and color adjustments also needed to stop at the edge of the picture. A test sheet paired an unchanged wallet with a color-adjusted one turned sideways. In both the PDF and JPEG, the white band on each side measured within two pixels of the requested eighth of an inch at 635 pixels per inch. The [color controls](src/tone.js) leave the working photo intact, so another crop can keep its own settings.

## 2026-12-21 · Trying a size before committing to it

A frame opening is hard to measure precisely. Could one sheet cover a few guesses while leaving a whole batch of portraits alone? A [test-fit layout](src/test-sheet.js) puts the same crop at several labeled sizes beside a 20 mm scale. In the first 4 × 6 inch PDF, the five outlines measured 31 × 38 through 35 × 42 mm. The original 33 × 40 mm cut was in the middle.

A4 brought up another ambiguity. It could be the paper in the printer or the finished photo. Both choices now have their own place. With the browser set to German, the exported A4 test page used decimal commas on the half-millimeter labels. Applying and undoing a tested size restored the original cut dimensions, crop and copy count.

## 2026-12-21 · Straight from a phone

Could someone start with the HEIC already in their camera roll and keep the entire job offline? The file picker used to exclude those photos. Chrome opened two HEIC versions of the built-in samples with the network disabled, found four faces and reopened the edited project from its ZIP. The [local decoder](src/heic/README.md) also had to respect the rotation stored in the photo. A tiled test pattern made that easy to see. Its blue corner landed at the top left of the portrait, just where it belonged.

## 2026-12-21 · Getting past the photo

Trying to reach the controls on a phone kept moving the picture. In a touch test at two phone widths, a swipe through the middle changed the crop and left the page exactly where it started. The same swipe now scrolls past the picture with the crop intact. **Move photo** gives that gesture back to the editor until **Done**.

The top controls had a similar ambiguity. Opening a saved project, adding photos and going to the print sheet looked like competing actions. **Project** now groups the file actions, and two numbered tabs show where you are. The browser can [remember the setup](src/preferences.js) for the next batch without keeping a single picture. An editable ZIP still carries its own settings.

