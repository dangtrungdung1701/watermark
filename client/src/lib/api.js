const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

async function withTimeout(promise, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await promise(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Probe for the Node/Sharp API. On GitHub Pages there is no backend, so this
 * quietly resolves to null and the app switches to in-browser processing.
 */
export async function detectServer() {
  try {
    const response = await withTimeout(
      (signal) => fetch(`${API_BASE}/api/health`, { signal }),
      3000,
    );
    if (!response.ok) return null;
    const data = await response.json();
    return data?.engine === "sharp" ? data : null;
  } catch {
    return null;
  }
}

export async function submitToServer({ images, options, logoFile }) {
  const body = new FormData();
  for (const file of images) body.append("images", file);

  body.append("mode", options.mode);
  body.append("text", options.text);
  body.append("color", options.color);
  body.append("opacity", String(options.opacity));
  body.append("margin", String(options.margin));
  body.append("position", options.position);
  body.append("textScale", String(options.textScale));
  body.append("logoScale", String(options.logoScale));
  body.append("x", String(options.x));
  body.append("y", String(options.y));
  body.append("repeat", options.repeat ? "true" : "false");
  body.append("tileSpacing", String(options.tileSpacing));
  body.append("tileAngle", String(options.tileAngle));
  if (logoFile) body.append("logo", logoFile);

  const response = await fetch(`${API_BASE}/api/watermark`, { method: "POST", body });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Máy chủ không thể xử lý ảnh.");
  }
  return { ...data, downloadUrl: `${API_BASE}/api/download/${data.jobId}` };
}
