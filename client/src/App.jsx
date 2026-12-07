import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ActionPanel from "./components/ActionPanel.jsx";
import PreviewStage from "./components/PreviewStage.jsx";
import ResultPanel from "./components/ResultPanel.jsx";
import SettingsPanel from "./components/SettingsPanel.jsx";
import UploadPanel from "./components/UploadPanel.jsx";
import { detectServer, submitToServer } from "./lib/api.js";
import { loadLogoAsset, processInBrowser } from "./lib/render.js";
import { DEFAULT_OPTIONS, normalizeOptions } from "../../shared/watermark-layout.js";

const MAX_FILES = 50;

const IDLE_STATUS = {
  tone: "idle",
  text: "Chọn ảnh và cấu hình watermark để bắt đầu.",
};

export default function App() {
  const [files, setFiles] = useState([]);
  const [logo, setLogo] = useState(null);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [server, setServer] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(IDLE_STATUS);
  const [result, setResult] = useState(null);

  const resultUrlRef = useRef(null);

  const images = useMemo(
    () =>
      files.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [files],
  );

  // Revoke preview URLs whenever the selection changes or the app unmounts.
  useEffect(
    () => () => {
      images.forEach((image) => URL.revokeObjectURL(image.url));
    },
    [images],
  );

  useEffect(() => {
    let active = true;
    detectServer().then((health) => {
      if (active) setServer(health);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    },
    [],
  );

  const updateOptions = useCallback((patch) => {
    setOptions((prev) => normalizeOptions({ ...prev, ...patch }));
  }, []);

  const clearResult = useCallback(() => {
    setResult(null);
    setStatus(IDLE_STATUS);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  }, []);

  const pickFiles = useCallback(
    (incoming) => {
      const picked = Array.from(incoming).filter((file) =>
        /^image\//.test(file.type),
      );
      if (!picked.length) return;

      if (picked.length > MAX_FILES) {
        setStatus({
          tone: "warn",
          text: `Chỉ nhận tối đa ${MAX_FILES} ảnh mỗi lần — đã lấy ${MAX_FILES} ảnh đầu tiên.`,
        });
      }

      setFiles(picked.slice(0, MAX_FILES));
      setPreviewIndex(0);
      setResult(null);
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    },
    [],
  );

  const clearFiles = useCallback(() => {
    setFiles([]);
    setPreviewIndex(0);
  }, []);

  const pickLogo = useCallback(async (file) => {
    if (!file) {
      setLogo(null);
      return;
    }
    try {
      const asset = await loadLogoAsset(file);
      setLogo(asset);
    } catch (error) {
      setLogo(null);
      setStatus({ tone: "error", text: error.message });
    }
  }, []);

  const handlePrev = useCallback(() => {
    setPreviewIndex((index) => (index - 1 + files.length) % files.length);
  }, [files.length]);

  const handleNext = useCallback(() => {
    setPreviewIndex((index) => (index + 1) % files.length);
  }, [files.length]);

  const validWatermark =
    options.mode === "text" ? options.text.trim().length > 0 : Boolean(logo);

  const canProcess = files.length > 0 && validWatermark && !busy;

  const handleProcess = useCallback(async () => {
    setBusy(true);
    setResult(null);
    setStatus({
      tone: "working",
      text: server
        ? "Đang thêm watermark trên máy chủ, vui lòng chờ."
        : "Đang xử lý ảnh ngay trong trình duyệt.",
    });

    try {
      if (server) {
        try {
          const data = await submitToServer({
            images: files,
            options,
            logoFile: logo?.file,
          });
          setResult({
            engine: "server",
            count: data.count,
            files: data.files,
            downloadUrl: data.downloadUrl,
          });
          setStatus({
            tone: "success",
            text: "Hoàn tất. Bạn có thể tải toàn bộ ảnh dạng ZIP.",
          });
          return;
        } catch (error) {
          // The API disappeared (e.g. GitHub Pages): fall back to canvas.
          if (!(error instanceof TypeError)) throw error;
          setServer(null);
        }
      }

      const data = await processInBrowser({
        images: files,
        options,
        logo,
        onProgress: (done, total) =>
          setStatus({
            tone: "working",
            text: `Đang xử lý ${done}/${total} ảnh trong trình duyệt…`,
          }),
      });

      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = data.downloadUrl;

      setResult({
        engine: "browser",
        count: data.count,
        files: data.files,
        downloadUrl: data.downloadUrl,
      });
      setStatus({
        tone: "success",
        text: "Hoàn tất. Ảnh được xử lý trong trình duyệt và chưa từng rời khỏi máy bạn.",
      });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error.message || "Không thể xử lý ảnh.",
      });
    } finally {
      setBusy(false);
    }
  }, [files, logo, options, server]);

  const currentImage = images[previewIndex] || null;

  return (
    <main className="shell">
      <header className="hero">
        <div className="brand-mark" aria-hidden="true">
          W
        </div>
        <div className="hero-copy">
          <p className="eyebrow">REACT · NODE · SHARP</p>
          <h1>Watermark Studio</h1>
          <p className="sub">
            Thêm watermark cho nhiều ảnh cùng lúc — trên máy chủ Sharp hoặc ngay
            trong trình duyệt.
          </p>
        </div>
        <div className={`engine engine-${server ? "server" : server === null ? "browser" : "checking"}`}>
          <span className="engine-dot" aria-hidden="true" />
          <span>
            {server
              ? "Sharp · máy chủ"
              : server === null
                ? "Canvas · trình duyệt"
                : "Đang kiểm tra…"}
          </span>
        </div>
      </header>

      <section className="panel">
        <div className="panel-heading">
          <div className="heading-main">
            <span className="step">01</span>
            <h2>Chọn ảnh</h2>
          </div>
          <span className="hint">JPG · PNG · WEBP · TIFF · tối đa 25MB/ảnh</span>
        </div>

        <UploadPanel
          images={images}
          previewIndex={previewIndex}
          onPickFiles={pickFiles}
          onClear={clearFiles}
          onSelect={setPreviewIndex}
        />

        {currentImage ? (
          <PreviewStage
            image={currentImage}
            index={previewIndex}
            total={images.length}
            options={options}
            logo={logo}
            onChange={updateOptions}
            onPrev={handlePrev}
            onNext={handleNext}
          />
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div className="heading-main">
            <span className="step">02</span>
            <h2>Thiết lập watermark</h2>
          </div>
        </div>

        <SettingsPanel
          options={options}
          logo={logo}
          onChange={updateOptions}
          onLogoChange={pickLogo}
        />
      </section>

      <ActionPanel
        canProcess={canProcess}
        busy={busy}
        status={status}
        engine={server}
        onProcess={handleProcess}
      />

      <ResultPanel result={result} />

      <footer>
        Ảnh chỉ được tải lên máy chủ khi bạn chạy bản Node.js. Trên GitHub Pages,
        mọi thao tác diễn ra trong trình duyệt.
      </footer>
    </main>
  );
}
