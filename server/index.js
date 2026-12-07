import express from "express";
import multer from "multer";
import archiver from "archiver";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createWatermarkedImage } from "./watermark.js";
import {
  normalizeOptions,
  outputExtension,
  outputFileName,
} from "../shared/watermark-layout.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CLIENT_DIST = path.join(ROOT, "client", "dist");
const OUTPUT_DIR = path.join(ROOT, "outputs");
const PORT = Number(process.env.PORT) || 3000;

const MAX_FILES = 50;
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const JOB_TTL_MS = 2 * 60 * 60 * 1000;

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/tiff",
]);
const LOGO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES + 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = file.fieldname === "logo" ? LOGO_TYPES : IMAGE_TYPES;
    if (allowed.has(file.mimetype)) return cb(null, true);
    return cb(
      new Error(
        file.fieldname === "logo"
          ? "Logo chỉ hỗ trợ JPG, PNG hoặc WEBP."
          : "Chỉ hỗ trợ JPG, PNG, WEBP hoặc TIFF.",
      ),
    );
  },
});

app.use(express.json({ limit: "1mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

/* ------------------------------------------------------------------ */
/* Lightweight rate limiting for the public API                        */
/* ------------------------------------------------------------------ */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_JOBS_PER_WINDOW = 40;
const hits = new Map();

function rateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const entry = hits.get(key);

  if (!entry || now - entry.start > WINDOW_MS) {
    hits.set(key, { start: now, count: 1 });
    return next();
  }
  if (entry.count >= MAX_JOBS_PER_WINDOW) {
    return res
      .status(429)
      .json({ error: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút." });
  }
  entry.count += 1;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of hits) {
    if (now - entry.start > WINDOW_MS) hits.delete(key);
  }
}, WINDOW_MS).unref();

/* ------------------------------------------------------------------ */
/* Job bookkeeping                                                     */
/* ------------------------------------------------------------------ */

async function cleanupOutputs() {
  try {
    const entries = await fsp.readdir(OUTPUT_DIR, { withFileTypes: true });
    const now = Date.now();
    await Promise.all(
      entries.map(async (entry) => {
        if (!entry.isDirectory()) return;
        const dir = path.join(OUTPUT_DIR, entry.name);
        const stat = await fsp.stat(dir).catch(() => null);
        if (stat && now - stat.mtimeMs > JOB_TTL_MS) {
          await fsp.rm(dir, { recursive: true, force: true });
        }
      }),
    );
  } catch (error) {
    if (error.code !== "ENOENT") console.error("cleanup failed:", error.message);
  }
}

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
cleanupOutputs();
setInterval(cleanupOutputs, 30 * 60 * 1000).unref();

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    engine: "sharp",
    maxFiles: MAX_FILES,
    maxFileSize: MAX_FILE_SIZE,
  });
});

app.post(
  "/api/watermark",
  rateLimit,
  upload.fields([
    { name: "images", maxCount: MAX_FILES },
    { name: "logo", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const images = req.files?.images || [];
      if (!images.length) {
        return res.status(400).json({ error: "Vui lòng chọn ít nhất một ảnh." });
      }

      const options = normalizeOptions({
        ...req.body,
        repeat: req.body.repeat === "true",
      });

      const logo = req.files?.logo?.[0]?.buffer;
      if (options.mode === "logo" && !logo) {
        return res.status(400).json({ error: "Vui lòng tải lên logo." });
      }
      if (options.mode === "text" && !options.text.trim()) {
        return res.status(400).json({ error: "Vui lòng nhập nội dung watermark." });
      }

      const jobId = crypto.randomUUID();
      const outDir = path.join(OUTPUT_DIR, jobId);
      await fsp.mkdir(outDir, { recursive: true });

      const files = [];
      let cursor = 0;

      // Small worker pool: keeps memory in check while staying fast.
      async function worker() {
        while (cursor < images.length) {
          const index = cursor++;
          const file = images[index];
          const result = await createWatermarkedImage(file, options, logo);
          const ext = outputExtension(result.format);
          const name = outputFileName(file.originalname, index, ext);
          await fsp.writeFile(path.join(outDir, name), result.buffer);
          files[index] = name;
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(3, images.length) }, () => worker()),
      );

      return res.json({
        jobId,
        count: files.length,
        files,
        engine: "sharp",
      });
    } catch (error) {
      console.error(error);
      const message = error.message || "Không thể xử lý ảnh.";
      const status = /quá lớn|File too large/i.test(message) ? 413 : 400;
      return res.status(status).json({ error: message });
    }
  },
);

app.get("/api/download/:jobId", async (req, res) => {
  const jobId = path.basename(req.params.jobId);
  const dir = path.join(OUTPUT_DIR, jobId);

  const exists = await fsp
    .stat(dir)
    .then((stat) => stat.isDirectory())
    .catch(() => false);
  if (!exists) return res.status(404).json({ error: "Không tìm thấy kết quả." });

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="watermarked-images.zip"');

  const archive = archiver("zip", { zlib: { level: 6 } });
  archive.on("error", (err) => {
    console.error("zip failed:", err.message);
    if (!res.headersSent) res.status(500).end();
  });
  archive.pipe(res);
  archive.directory(dir, false);
  await archive.finalize();
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Không tìm thấy API." });
});

/* ------------------------------------------------------------------ */
/* Static React build (production)                                     */
/* ------------------------------------------------------------------ */

if (fs.existsSync(CLIENT_DIST)) {
  app.use(
    express.static(CLIENT_DIST, {
      index: false,
      maxAge: "1h",
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    }),
  );

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res
      .status(200)
      .type("text/plain")
      .send(
        "Watermark Studio API is running.\n\n" +
          "The React client has not been built yet.\n" +
          "Run: npm run build && npm start\n" +
          "Dev mode: npm run dev\n",
      );
  });
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Mỗi ảnh tối đa 25MB."
        : err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE"
          ? `Tối đa ${MAX_FILES} ảnh mỗi lần.`
          : "Tệp tải lên không hợp lệ.";
    return res.status(400).json({ error: message });
  }
  return res.status(400).json({ error: err.message || "Yêu cầu không hợp lệ." });
});

const server = app.listen(PORT, () => {
  console.log(`Watermark Studio API running at http://localhost:${PORT}`);
  console.log(`Static client: ${fs.existsSync(CLIENT_DIST) ? CLIENT_DIST : "not built"}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
