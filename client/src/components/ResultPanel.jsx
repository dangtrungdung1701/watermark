export default function ResultPanel({ result }) {
  if (!result) return null;

  const preview = result.files.slice(0, 4).join(" · ");
  const extra =
    result.files.length > 4 ? ` · +${result.files.length - 4} ảnh khác` : "";

  return (
    <section className="result" aria-live="polite">
      <div className="success-icon" aria-hidden="true">
        ✓
      </div>
      <div className="result-copy">
        <h2>Đã xử lý xong!</h2>
        <p>
          Đã tạo watermark cho {result.count} ảnh bằng{" "}
          {result.engine === "server"
            ? "Sharp trên máy chủ"
            : "Canvas trong trình duyệt"}
          .
        </p>
        <p className="result-files">
          {preview}
          {extra}
        </p>
      </div>
      <a
        className="download"
        href={result.downloadUrl}
        download="watermarked-images.zip"
      >
        Tải tất cả (.ZIP) ↓
      </a>
    </section>
  );
}
