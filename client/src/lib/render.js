import JSZip from "jszip";
import {
  fitInside,
  getSingleLayout,
  getTiledLayout,
  normalizeOptions,
  outputExtension,
  outputFileName,
  outputMimeType,
  textFontSize,
  textOverlaySize,
} from "../../../shared/watermark-layout.js";
import {
  textOverlaySvg,
  tileContentMarkup,
  tileSpriteSvg,
} from "../../../shared/svg.js";

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Không đọc được tệp."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "Trình duyệt không đọc được ảnh này. TIFF cần xử lý qua máy chủ (npm start).",
        ),
      );
    img.src = src;
  });
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        /* fall through to <img> decoding */
      }
    }
  }
  return loadImageElement(URL.createObjectURL(file));
}

function bitmapSize(bitmap) {
  return {
    width: bitmap.width || bitmap.naturalWidth,
    height: bitmap.height || bitmap.naturalHeight,
  };
}

function releaseBitmap(bitmap) {
  if (typeof bitmap.close === "function") bitmap.close();
}

function svgToImage(markup) {
  return loadImageElement(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`,
  );
}

export async function loadLogoAsset(file) {
  if (!file) return null;
  const dataUrl = await fileToDataUrl(file);
  const image = await loadImageElement(dataUrl);
  return { file, dataUrl, width: image.naturalWidth, height: image.naturalHeight };
}

function drawSingleText(ctx, width, height, options) {
  const text = options.text.trim();
  if (!text) throw new Error("Vui lòng nhập nội dung watermark.");

  const fontSize = textFontSize(width, height, options);
  const natural = textOverlaySize(text, fontSize);
  const maxWidth = Math.max(1, Math.round(width * 0.75));

  let drawWidth = natural.width;
  let drawHeight = natural.height;
  if (drawWidth > maxWidth) {
    const scale = maxWidth / drawWidth;
    drawWidth = maxWidth;
    drawHeight = Math.max(1, Math.round(natural.height * scale));
  }

  return svgToImage(
    textOverlaySvg({
      text,
      width: natural.width,
      height: natural.height,
      fontSize,
      color: options.color,
    }),
  ).then((image) => {
    const placement = getSingleLayout({
      width,
      height,
      overlayWidth: drawWidth,
      overlayHeight: drawHeight,
      options,
    });
    ctx.drawImage(
      image,
      0,
      0,
      natural.width,
      natural.height,
      placement.left,
      placement.top,
      drawWidth,
      drawHeight,
    );
  });
}

async function drawSingleLogo(ctx, width, height, options, logo) {
  if (!logo) throw new Error("Vui lòng tải lên logo.");
  const size = fitInside(
    logo.width,
    logo.height,
    Math.max(1, Math.round((width * options.logoScale) / 100)),
    Math.max(1, Math.round(height * 0.3)),
  );
  const placement = getSingleLayout({
    width,
    height,
    overlayWidth: size.width,
    overlayHeight: size.height,
    options,
  });

  const bitmap = await loadBitmap(logo.file);
  ctx.save();
  ctx.globalAlpha = options.opacity / 100;
  ctx.drawImage(bitmap, placement.left, placement.top, size.width, size.height);
  ctx.restore();
  releaseBitmap(bitmap);
}

async function drawTiled(ctx, width, height, options, logo) {
  const layout = getTiledLayout({ width, height, options });
  let tileLogo = null;

  if (options.mode === "logo") {
    if (!logo) throw new Error("Vui lòng tải lên logo.");
    const size = fitInside(
      logo.width,
      logo.height,
      layout.logoWidth,
      layout.logoMaxHeight,
    );
    tileLogo = { dataUri: logo.dataUrl, width: size.width, height: size.height };
  } else if (!options.text.trim()) {
    throw new Error("Vui lòng nhập nội dung watermark.");
  }

  const content = tileContentMarkup({
    mode: options.mode,
    text: options.text.trim(),
    color: options.color,
    fontSize: layout.fontSize,
    tileWidth: layout.tileWidth,
    tileHeight: layout.tileHeight,
    opacity: layout.opacity,
    logo: tileLogo,
  });

  const tile = await svgToImage(
    tileSpriteSvg({
      tileWidth: layout.tileWidth,
      tileHeight: layout.tileHeight,
      content,
    }),
  );

  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) throw new Error("Không thể dựng watermark lặp.");

  ctx.save();
  if (typeof pattern.setTransform === "function") {
    // Matches the server's SVG patternTransform: rotate around the origin.
    pattern.setTransform(new DOMMatrix().rotate(layout.angle));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  } else {
    // Fallback: rotate the canvas around the image centre.
    ctx.translate(width / 2, height / 2);
    ctx.rotate((layout.angle * Math.PI) / 180);
    ctx.translate(-width / 2, -height / 2);
    const diagonal = Math.hypot(width, height);
    ctx.fillStyle = pattern;
    ctx.fillRect(
      -diagonal / 2,
      -diagonal / 2,
      width + diagonal,
      height + diagonal,
    );
  }
  ctx.restore();
}

function canvasToBlob(canvas, mime) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Không thể xuất ảnh."))),
      mime,
      0.92,
    );
  });
}

/** Render one image in the browser and return a downloadable blob. */
export async function renderWatermarkedImage(file, rawOptions, logo, index = 0) {
  const options = normalizeOptions(rawOptions);
  const bitmap = await loadBitmap(file);
  const { width, height } = bitmapSize(bitmap);

  if (!width || !height) {
    throw new Error(`Không đọc được ảnh: ${file.name}`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ canvas.");

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  releaseBitmap(bitmap);

  if (options.repeat) {
    await drawTiled(ctx, width, height, options, logo);
  } else if (options.mode === "logo") {
    await drawSingleLogo(ctx, width, height, options, logo);
  } else {
    await drawSingleText(ctx, width, height, options);
  }

  const format = file.type === "image/png"
    ? "png"
    : file.type === "image/webp"
      ? "webp"
      : "jpeg";
  const blob = await canvasToBlob(canvas, outputMimeType(format));
  const ext = outputExtension(format);

  return { name: outputFileName(file.name, index, ext), blob, ext };
}

/** Render every file sequentially and zip the results. */
export async function processInBrowser({ images, options, logo, onProgress }) {
  const results = [];

  for (let index = 0; index < images.length; index += 1) {
    onProgress?.(index + 1, images.length);
    const result = await renderWatermarkedImage(
      images[index],
      options,
      logo,
      index,
    );
    results.push(result);
  }

  const zip = new JSZip();
  for (const result of results) zip.file(result.name, result.blob);
  const archive = await zip.generateAsync({ type: "blob" });

  return {
    count: results.length,
    files: results.map((result) => result.name),
    downloadUrl: URL.createObjectURL(archive),
  };
}
