//! One instance per worker. Rust owns both buffers until the worker is discarded.
use heifer::{Image, Options, PreviewOptions, decode_preview_rgba8};
use std::cell::RefCell;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static PHOTO: RefCell<Option<Image<u8>>> = const { RefCell::new(None) };
}

// JS fills this slice before calling decode. No raw pointers come in from JS.
#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|bytes| {
        bytes.resize(len, 0);
        bytes.as_mut_ptr()
    })
}

// Decode the primary still, including its display transforms and color profile.
// Large tiled phone photos downsample directly from the grid to working pixels.
#[unsafe(no_mangle)]
pub extern "C" fn decode() -> *const u8 {
    let limits = Options::new()
        .with_max_threads(1)
        .with_max_pixels(64_000_000)
        .with_fallback_to_coded_color(true);
    let options = PreviewOptions::new(4096, 4096)
        .with_max_canvas_pixels(128_000_000)
        .with_decode_options(limits);
    let result = INPUT.with_borrow(|bytes| {
        let info = heifer::read_info(bytes)?;
        if info.width.max(info.height) <= 4096 {
            // Skip the large resampling buffer for ordinary 12 MP phone images.
            heifer::decode_srgb_rgba8(bytes, &limits)
        } else {
            decode_preview_rgba8(bytes, &options)
        }
    });
    match result {
        Ok(image) => {
            let pixels = image.data.as_ptr();
            PHOTO.set(Some(image));
            pixels
        }
        Err(_) => std::ptr::null(),
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn width() -> u32 {
    PHOTO.with_borrow(|photo| photo.as_ref().map_or(0, |img| img.width))
}

#[unsafe(no_mangle)]
pub extern "C" fn height() -> u32 {
    PHOTO.with_borrow(|photo| photo.as_ref().map_or(0, |img| img.height))
}
