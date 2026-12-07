/**
 * Geometry shared by the browser canvas renderer and the Sharp server renderer,
 * so previews and final output agree on sizes and placement.
 */

export const POSITIONS = [
  "top-left",
  "top-right",
  "center",
  "bottom-left",
  "bottom-right",
  "custom",
];

export const DEFAULT_OPTIONS = Object.freeze({
  mode: "text",
  text: "© Your Brand",
  color: "#ffffff",
  opacity: 65,
  position: "bottom-right",
  margin: 3,
  textScale: 5,
  logoScale: 20,
  x: 92,
  y: 88,
  repeat: false,
  tileSpacing: 22,
  tileAngle: -30,
});

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Coerce any (form data / UI) payload into safe, typed options. */
export function normalizeOptions(input = {}) {
  return {
    mode: input.mode === "logo" ? "logo" : "text",
    text: String(input.text ?? "").slice(0, 100),
    color: /^#[0-9a-f]{6}$/i.test(input.color ?? "")
      ? input.color
      : DEFAULT_OPTIONS.color,
    opacity: clamp(input.opacity ?? DEFAULT_OPTIONS.opacity, 5, 100),
    position: POSITIONS.includes(input.position)
      ? input.position
      : DEFAULT_OPTIONS.position,
    margin: clamp(input.margin ?? DEFAULT_OPTIONS.margin, 0, 30),
    textScale: clamp(input.textScale ?? DEFAULT_OPTIONS.textScale, 2, 15),
    logoScale: clamp(input.logoScale ?? DEFAULT_OPTIONS.logoScale, 5, 60),
    x: clamp(input.x ?? DEFAULT_OPTIONS.x, 0, 100),
    y: clamp(input.y ?? DEFAULT_OPTIONS.y, 0, 100),
    repeat: input.repeat === true || input.repeat === "true",
    tileSpacing: clamp(input.tileSpacing ?? DEFAULT_OPTIONS.tileSpacing, 8, 45),
    tileAngle: clamp(input.tileAngle ?? DEFAULT_OPTIONS.tileAngle, -60, 60),
  };
}

/** Font size (in source-image pixels) for a single text watermark. */
export function textFontSize(width, height, options) {
  return Math.max(12, Math.round((Math.min(width, height) * options.textScale) / 100));
}

/**
 * Estimated natural size of the single-text overlay. Mirrors the value used by
 * the SVG renderer and keeps long strings from running past the image edges.
 */
export function textOverlaySize(text, fontSize) {
  const length = Math.max(1, String(text).length);
  return {
    width: Math.max(1, Math.round(fontSize * Math.max(4, length * 0.72))),
    height: Math.max(1, Math.round(fontSize * 1.8)),
  };
}

/** Top-left placement of a single overlay, in source-image pixels. */
export function getSingleLayout({ width, height, overlayWidth, overlayHeight, options }) {
  const padX = Math.round((width * options.margin) / 100);
  const padY = Math.round((height * options.margin) / 100);
  let left = padX;
  let top = padY;

  if (options.position.includes("right")) left = width - overlayWidth - padX;
  if (options.position.includes("bottom")) top = height - overlayHeight - padY;

  if (options.position === "center") {
    left = Math.round((width - overlayWidth) / 2);
    top = Math.round((height - overlayHeight) / 2);
  }

  if (options.position === "custom") {
    left = Math.round((width * options.x) / 100 - overlayWidth / 2);
    top = Math.round((height * options.y) / 100 - overlayHeight / 2);
  }

  return {
    left: Math.round(clamp(left, 0, Math.max(0, width - overlayWidth))),
    top: Math.round(clamp(top, 0, Math.max(0, height - overlayHeight))),
  };
}

/** Tile metrics for the repeated / full-page watermark mode. */
export function getTiledLayout({ width, height, options }) {
  const minSide = Math.min(width, height);
  const spacing = options.tileSpacing / 100;
  return {
    minSide,
    angle: options.tileAngle,
    opacity: options.opacity / 100,
    fontSize: Math.max(12, Math.round((minSide * options.textScale) / 100)),
    tileWidth: Math.max(90, Math.round(minSide * spacing * 2.5)),
    tileHeight: Math.max(70, Math.round(minSide * spacing * 1.8)),
    logoWidth: Math.max(24, Math.round((minSide * options.logoScale) / 100)),
    logoMaxHeight: Math.max(18, Math.round(minSide * 0.25)),
  };
}

/** Fit a source box inside a target box without ever enlarging it. */
export function fitInside(sourceWidth, sourceHeight, maxWidth, maxHeight) {
  const scale = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    scale,
  };
}

export function outputExtension(format) {
  if (format === "png" || format === "webp") return format;
  return "jpg";
}

export function outputMimeType(format) {
  if (format === "png" || format === "webp") return `image/${format}`;
  return "image/jpeg";
}

export function safeBaseName(name, index) {
  const base = String(name ?? "")
    .replace(/\.[^.]+$/, "")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .slice(0, 80);
  return base || `image-${index + 1}`;
}

export function outputFileName(name, index, ext) {
  return `${String(index + 1).padStart(2, "0")}-${safeBaseName(name, index)}-watermarked.${ext}`;
}
