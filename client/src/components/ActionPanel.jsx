export default function ActionPanel({
  canProcess,
  busy,
  status,
  engine,
  onProcess,
}) {
  const engineLabel = engine
    ? "Sharp trên máy chủ Node.js"
    : engine === null
      ? "Canvas trong trình duyệt"
      : "đang kiểm tra engine";

  return (
    <section className="action-panel">
      <div className="action-copy">
        <h2>Sẵn sàng xử lý?</h2>
        <p className={`status status-${status.tone}`} role="status">
          {status.text}
        </p>
        <p className="action-engine">Engine: {engineLabel}</p>
      </div>
      <button
        type="button"
        className={`primary${busy ? " busy" : ""}`}
        disabled={!canProcess}
        onClick={onProcess}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : <span aria-hidden="true">✦</span>}
        {busy ? "Đang xử lý…" : "Tạo watermark"}
      </button>
    </section>
  );
}
