import sharp from "sharp";
import {
  getSingleLayout,
  getTiledLayout,
  textFontSize,
  textOverlaySize,
  fitInside,
} from "../shared/watermark-layout.js";
import {
  logoOverlaySvg,
  textOverlaySvg,
  tileContentMarkup,
  tiledPatternSvg,
} from "../shared/svg.js";

const SUPPORTED_FALLBACK = "jpeg";

/** Rasterize a buffer with Sharp and return both data and metadata. */
async function toPng(sharpInstance) {
  return sharpInstance.png().toBuffer({ resolveWithObject: true });
}

/** Normalize EXIF orientation up front so overlay coordinates are exact. */
async function orientImage(buffer) {
  const { data, info } = await sharp(buffer, { failOn: "none", animated: false })
    .rotate()
    .toBuffer({ resolveWithObject: true });
  return {
    data,
    width: info.width,
    height: info.height,
    format: info.format,
  };
}

async function prepareLogo(logoBuffer, maxWidth, maxHeight) {
  const oriented = await orientImage(logoBuffer);
  const size = fitInside(oriented.width, oriented.height, maxWidth, maxHeight);
  const { data } = await toPng(
    sharp(oriented.data).resize({
      width: size.width,
      height: size.height,
      fit: "inside",
      withoutEnlargement: true,
    }),
  );

  return {
    dataUri: `data:image/png;base64,${data.toString("base64")}`,
    width: size.width,
    height: size.height,
  };
}

async function renderSingleText(base, width, height, options) {
  const text = options.text.trim();
  if (!text) throw new Error("Vui lòng nhập nội dung watermark.");

  const fontSize = textFontSize(width, height, options);
  const natural = textOverlaySize(text, fontSize);
  const overlay = await toPng(
    sharp(Buffer.from(textOverlaySvg({ text, width: natural.width, height: natural.height, fontSize, color: options.color }))),
  );

  // Keep the mark inside 75% of the image width, like the live preview.
  const maxWidth = Math.max(1, Math.round(width * 0.75));
  let overlayWidth = overlay.info.width;
  let overlayHeight = overlay.info.height;
  let overlayInput = overlay.data;

  if (overlayWidth > maxWidth) {
    const resized = await toPng(sharp(overlay.data).resize({ width: maxWidth }));
    overlayInput = resized.data;
    overlayWidth = resized.info.width;
    overlayHeight = resized.info.height;
  }

  const placement = getSingleLayout({
    width,
    height,
    overlayWidth,
    overlayHeight,
    options,
  });

  return base.composite([{ input: overlayInput, left: placement.left, top: placement.top }]);
}

async function renderSingleLogo(base, width, height, options, logoBuffer) {
  const logo = await prepareLogo(
    logoBuffer,
    Math.max(1, Math.round((width * options.logoScale) / 100)),
    Math.max(1, Math.round(height * 0.3)),
  );

  const overlay = await toPng(
    sharp(
      Buffer.from(
        logoOverlaySvg({
          dataUri: logo.dataUri,
          width: logo.width,
          height: logo.height,
          opacity: options.opacity / 100,
        }),
      ),
    ),
  );

  const placement = getSingleLayout({
    width,
    height,
    overlayWidth: logo.width,
    overlayHeight: logo.height,
    options,
  });

  return base.composite([{ input: overlay.data, left: placement.left, top: placement.top }]);
}

async function renderTiled(base, width, height, options, logoBuffer) {
  const layout = getTiledLayout({ width, height, options });
  let logo = null;

  if (options.mode === "logo") {
    if (!logoBuffer) throw new Error("Vui lòng tải lên logo.");
    logo = await prepareLogo(logoBuffer, layout.logoWidth, layout.logoMaxHeight);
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
    logo,
  });

  const overlay = await toPng(
    sharp(
      Buffer.from(
        tiledPatternSvg({
          width,
          height,
          angle: layout.angle,
          tileWidth: layout.tileWidth,
          tileHeight: layout.tileHeight,
          content,
        }),
      ),
    ),
  );

  return base.composite([{ input: overlay.data, left: 0, top: 0 }]);
}

/**
 * Produce a watermarked image buffer.
 *
 * @param {{ buffer: Buffer, originalname: string }} file
 * @param {ReturnType<import("../shared/watermark-layout.js").normalizeOptions>} options
 * @param {Buffer|undefined} logoBuffer
 */
export async function createWatermarkedImage(file, options, logoBuffer) {
  const source = await orientImage(file.buffer);
  if (!source.width || !source.height) {
    throw new Error(`Không đọc được ảnh: ${file.originalname}`);
  }

  const base = sharp(source.data);
  let pipeline;

  if (options.repeat) {
    pipeline = await renderTiled(base, source.width, source.height, options, logoBuffer);
  } else if (options.mode === "logo") {
    if (!logoBuffer) throw new Error("Vui lòng tải lên logo.");
    pipeline = await renderSingleLogo(base, source.width, source.height, options, logoBuffer);
  } else {
    pipeline = await renderSingleText(base, source.width, source.height, options);
  }

  const format = ["png", "webp", "jpeg"].includes(source.format)
    ? source.format
    : SUPPORTED_FALLBACK;

  if (format === "png") {
    return { buffer: await pipeline.png({ compressionLevel: 9 }).toBuffer(), format };
  }
  if (format === "webp") {
    return { buffer: await pipeline.webp({ quality: 92 }).toBuffer(), format };
  }
  return { buffer: await pipeline.jpeg({ quality: 92, mozjpeg: true }).toBuffer(), format };
}

export { orientImage };
