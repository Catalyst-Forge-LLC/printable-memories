# Offline HEIC import

The regular Node build packs `decoder.wasm` into the worker as gzipped base64. The browser reads this code only if native decoding fails for a HEIC or HEIF photo. The app starts a fresh worker per file, transfers RGBA pixels back to the editor and terminates the worker, including on Stop, failure or timeout. The policy permits blob workers and WebAssembly compilation while keeping network connections disabled.

The decoder uses [Heifer](https://github.com/HarpeLm/Heifer) 1.7.0 with only the HEIC feature enabled. The [MIT notice](../vendor/heifer-LICENSE.txt) covers heifer, heifer-isobmff and heifer-hevc-dec. The Rust source and Cargo lockfile are here to make the bundled binary replaceable. The module imports no host functions.

To regenerate the binary, use Rust with the wasm32-unknown-unknown target. The initial build used Rust 1.100.1. Run these commands from the repository root.

```sh
rustup target add wasm32-unknown-unknown
node src/heic/rebuild.cjs
npm test
npm run build
```

The wrapper decodes ordinary images directly to 8-bit sRGB pixels. It requests the coded colors if profile conversion is unavailable. For photos over 4,096 pixels on a side the preview path can downsample tiles during decode. The limits are 64 million pixels for whole decoded images, 128 million for tiled canvases and 512 MiB of WebAssembly memory. The editor applies its usual working size after decoding.

Both test files are generated color quadrants with a clockwise quarter turn. `portrait.heic` is an 8-bit 160 × 96 still. `grid.heic` is a 10-bit 8 × 6 grid of 512-pixel tiles cropped to 4032 × 3024. After rotation the corners should be blue and red above yellow and green. Only the decoder and worker are bundled in the app.
