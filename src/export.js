// Shared print geometry. Coordinates are in millimetres from the paper's top left.
(() => {
  'use strict';
  // Avoid a fractional extra row when a rasterizer rounds the page bounds up.
  const pt = mm => Number((mm * 72 / 25.4).toFixed(8));
  const cutWidth = 0.10;
  const rulerLabel = metric => metric ? '20 mm / 2 cm' : '1 inch / 25.4 mm';
  const labelPoints = 6.6;
  const barWidth = 0.16;

  function ruler({ x, y }, metric) {
    const half=metric?10:12.7;
    const left = x - half, right = x + half;
    return [
      [left, y + 1.4, right, y + 1.4],
      [left, y + 0.3, left, y + 2.5],
      [right, y + 0.3, right, y + 2.5]
    ];
  }

  function frame(ctx, w, h, shape) {
    ctx.beginPath();
    if (shape === 'rect') ctx.rect(-w / 2, -h / 2, w, h);
    else ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  }

  function drawPhoto(ctx, { shape, draw }, item, outline, {w,h,turned}) {
    ctx.save();
    frame(ctx, w, h, shape);
    ctx.clip();
    // A quarter turn packs the finished cutout. Its crop is already framed
    // for the chosen orientation and must not be recalculated on the sheet.
    if (turned) ctx.rotate(Math.PI / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    draw(ctx, item);
    ctx.restore();
    if (outline) {
      frame(ctx, w, h, shape);
      ctx.strokeStyle = '#605d58';
      ctx.lineWidth = cutWidth;
      ctx.stroke();
    }
  }

  function paintSheet(ctx, options) {
    const { pw, ph, pages, items, pageIndex = 0, progress } = options;
    const page = pages[pageIndex];
    if (!page) throw new Error('No printable sheet at this size.');
    let first = 0;
    for (let i = 0; i < pageIndex; i++) first += pages[i].slots.length;
    ctx.save();
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, pw, ph);
    page.slots.forEach((slot, index) => {
      ctx.save();
      ctx.translate(slot.x, slot.y);
      drawPhoto(ctx, options, items[first + index], true, slot.w ? slot : options);
      ctx.restore();
      if(slot.label){
        ctx.fillStyle='#303c36';
        ctx.font='2.6px Arial, sans-serif';
        ctx.textAlign='center';ctx.textBaseline='alphabetic';
        ctx.fillText(slot.label,slot.x,slot.labelY,30);
      }
      progress?.(index + 1, page.slots.length);
    });
    if (page.bar) {
      ctx.fillStyle = ctx.strokeStyle = '#414141';
      ctx.lineWidth = barWidth;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      for (const [x, y, x2, y2] of ruler(page.bar, options.metric)) {
        ctx.moveTo(x, y);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = (labelPoints * 25.4 / 72) + 'px Arial, sans-serif';
      ctx.fillText(rulerLabel(options.metric), page.bar.x, page.bar.y - 0.8);
    }
    ctx.restore();
  }

  // 635 dpi equals exactly 25 pixels per mm. Bound allocations on mobile browsers.
  function surface(width, height) {
    const target = Math.max(width, height) <= 152.401 && Math.min(width, height) <= 101.601
      ? 635 : 300;
    const dpi = Math.min(target, Math.floor(4096 * 25.4 / Math.max(width, height)),
      Math.floor(25.4 * Math.sqrt(15000000 / (width * height))));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * dpi / 25.4);
    canvas.height = Math.round(height * dpi / 25.4);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx || !canvas.width || !canvas.height) throw new Error('This image size is too large for the browser.');
    ctx.scale(canvas.width / width, canvas.height / height);
    return { canvas, ctx, dpi };
  }

  function encode(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob && blob.type === 'image/jpeg'
        ? resolve(blob) : reject(new Error('JPEG export failed. Try a smaller paper size.')),
      'image/jpeg', 0.98);
    });
  }

  // Canvas encoders generally mark JPEGs as 72 or 96 dpi. Supply the actual
  // resolution in a single JFIF header, preserving scan data and colour profiles.
  async function setDpi(blob, dpi) {
    const data = new Uint8Array(await blob.arrayBuffer());
    const header = Uint8Array.of(255,216, 255,224,0,16, 74,70,73,70,0, 1,1,1,
      dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0,0);
    const parts = [header];
    let pos = 2;
    while (data[pos] === 255 && (data[pos + 1] & 0xf0) === 0xe0) {
      const type = data[pos + 1];
      const end = pos + 2 + (data[pos + 2] << 8) + data[pos + 3];
      if (type !== 0xe0 && type !== 0xe1) parts.push(data.subarray(pos, end));
      pos = end;
    }
    parts.push(data.subarray(pos));
    return new Blob(parts, { type: 'image/jpeg' });
  }

  // Sixteen cubic arcs keep the PDF cut path and the canvas ellipse coincident.
  function cutPath(lib, shape, cx, cy, width, height) {
    const a = width / 2, b = height / 2;
    if (shape === 'rect') return [lib.rectangle(cx - a, cy - b, width, height)];
    const step = Math.PI / 8, k = 4 / 3 * Math.tan(step / 4);
    const ops = [lib.moveTo(cx + a, cy)];
    for (let i = 0; i < 16; i++) {
      const u = i * step, v = (i + 1) * step;
      ops.push(lib.appendBezierCurve(
        cx + a * (Math.cos(u) - k * Math.sin(u)), cy + b * (Math.sin(u) + k * Math.cos(u)),
        cx + a * (Math.cos(v) + k * Math.sin(v)), cy + b * (Math.sin(v) - k * Math.cos(v)),
        cx + a * Math.cos(v), cy + b * Math.sin(v)));
    }
    ops.push(lib.closePath());
    return ops;
  }

  async function pdf(options) {
    const { pw, ph, shape, pages, items, title, progress } = options;
    const lib = globalThis.PDFLib;
    const doc = await lib.PDFDocument.create();
    if (title) doc.setTitle(title);
    doc.catalog.getOrCreateViewerPreferences().setPrintScaling(lib.PrintScaling.None);
    const font = await doc.embedFont(lib.StandardFonts.Helvetica);
    const ink = lib.grayscale(0.255), edge = lib.grayscale(0.36);
    // Reuse a single raster buffer, including when successive slots change
    // aspect. A duplicate print may appear upright on one page and turned on another.
    let buffer = null;
    const upright = new Map(), rotated = new Map();
    let index = 0;
    try {
      for (const sheet of pages) {
        const page = doc.addPage([pt(pw), pt(ph)]);
        for (const slot of sheet.slots) {
          const item = items[index];
          const physical = slot.w ? slot : options;
          const { w, h, turned } = physical;
          const cache = turned ? rotated : upright;
          if (!cache.has(item)) {
            if (!buffer || buffer.w !== w || buffer.h !== h) {
              if (buffer) buffer.canvas.width = buffer.canvas.height = 0;
              buffer = { ...surface(w, h), w, h };
              buffer.ctx.translate(w / 2, h / 2);
            }
            const { canvas, ctx } = buffer;
            // Only embed the printable portion, never the original file or EXIF.
            ctx.fillStyle = 'white';
            ctx.fillRect(-w / 2, -h / 2, w, h);
            drawPhoto(ctx, options, item, false, physical);
            const data = await encode(canvas);
            cache.set(item, await doc.embedJpg(await data.arrayBuffer()));
          }
          const x = pt(slot.x), y = pt(ph - slot.y);
          const width = pt(w), height = pt(h);
          const path = cutPath(lib, shape, x, y, width, height);
          page.pushOperators(lib.pushGraphicsState(), ...path, lib.clip(), lib.endPath());
          page.drawImage(cache.get(item), { x: x - width / 2, y: y - height / 2, width, height });
          page.pushOperators(lib.popGraphicsState(), lib.pushGraphicsState(),
            lib.setLineWidth(pt(cutWidth)), lib.setStrokingColor(edge), ...path,
            lib.stroke(), lib.popGraphicsState());
          if(slot.label){
            const size=Math.min(pt(2.6),pt(30)/font.widthOfTextAtSize(slot.label,1));
            page.drawText(slot.label,{font,size,color:ink,
              x:x-font.widthOfTextAtSize(slot.label,size)/2,y:pt(ph-slot.labelY)});
          }
          index++;
          progress?.(index, items.length);
        }
        if (sheet.bar) {
          const scaleLabel=rulerLabel(options.metric);
          for (const [x, y, x2, y2] of ruler(sheet.bar,options.metric)) {
            page.drawLine({ start: { x: pt(x), y: pt(ph - y) },
              end: { x: pt(x2), y: pt(ph - y2) }, thickness: pt(barWidth), color: ink });
          }
          page.drawText(scaleLabel, {
            x: pt(sheet.bar.x) - font.widthOfTextAtSize(scaleLabel, labelPoints) / 2,
            y: pt(ph - sheet.bar.y + 0.8), size: labelPoints, font, color: ink
          });
        }
      }
      return new Blob([await doc.save()], { type: 'application/pdf' });
    } finally {
      if (buffer) buffer.canvas.width = buffer.canvas.height = 0;
    }
  }

  async function makePrint(options) {
    const { pw, ph, pages, items, kind } = options;
    if (!pages.length || !items.length) throw new Error('No photos fit on this sheet.');
    if (pages.reduce((n, page) => n + page.slots.length, 0) !== items.length) {
      throw new Error('The layout changed. Please check the print preview and export again.');
    }
    if (kind === 'pdf') return pdf(options);
    const { canvas, ctx, dpi } = surface(pw, ph);
    try {
      paintSheet(ctx, options);
      return await setDpi(await encode(canvas), dpi);
    } finally {
      canvas.width = canvas.height = 0;
    }
  }

  globalThis.paintSheet = paintSheet;
  globalThis.makePrint = makePrint;
})();
