/**
 * SVG markup builders shared by the browser renderer (rasterized with an
 * <img> + canvas) and the Sharp renderer (rasterized server-side).
 */

const XML_ESCAPES = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  "'": "&apos;",
  '"': "&quot;",
};

export function escapeXml(value) {
  return String(value ?? "").replace(/[<>&'"]/g, (c) => XML_ESCAPES[c]);
}

/** Single-line text overlay rendered at its natural size. */
export function textOverlaySvg({ text, width, height, fontSize, color }) {
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <style>
    text{font-family:Arial,Helvetica,sans-serif;font-weight:700;paint-order:stroke;stroke:rgba(0,0,0,.28);stroke-width:2px;stroke-linejoin:round}
  </style>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="${fontSize}" fill="${escapeXml(color)}">${escapeXml(text)}</text>
</svg>`;
}

/**
 * Content of one repeated tile (centered text or logo). Used inside an SVG
 * <pattern> on the server and inside a standalone tile sprite in the browser.
 */
export function tileContentMarkup({
  mode,
  text,
  color,
  fontSize,
  tileWidth,
  tileHeight,
  opacity,
  logo,
}) {
  if (mode === "logo" && logo?.dataUri) {
    const x = (tileWidth - logo.width) / 2;
    const y = (tileHeight - logo.height) / 2;
    return `<image href="${logo.dataUri}" x="${x}" y="${y}" width="${logo.width}" height="${logo.height}" preserveAspectRatio="xMidYMid meet" opacity="${opacity}"/>`;
  }

  return `<text x="${tileWidth / 2}" y="${tileHeight / 2}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${fontSize}" fill="${escapeXml(color)}" stroke="rgba(0,0,0,.22)" stroke-width="2" paint-order="stroke" opacity="${opacity}">${escapeXml(text)}</text>`;
}

/** Full-image tiled overlay (server-side compositing). */
export function tiledPatternSvg({ width, height, angle, tileWidth, tileHeight, content }) {
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="wm" width="${tileWidth}" height="${tileHeight}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">${content}</pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#wm)"/>
</svg>`;
}

/** Standalone one-tile sprite (browser-side pattern fill). */
export function tileSpriteSvg({ tileWidth, tileHeight, content }) {
  return `<svg width="${tileWidth}" height="${tileHeight}" viewBox="0 0 ${tileWidth} ${tileHeight}" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
}

/** Tiny logo overlay that applies opacity without touching the source file. */
export function logoOverlaySvg({ dataUri, width, height, opacity }) {
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <image href="${dataUri}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" opacity="${opacity}"/>
</svg>`;
}
