import { useRef, useState } from "react";

const ACCEPT = "image/jpeg,image/png,image/webp,image/tiff";

export default function UploadPanel({
  images,
  previewIndex,
  onPickFiles,
  onClear,
  onSelect,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const totalMb =
    images.reduce((sum, image) => sum + image.file.size, 0) / 1024 / 1024;
  const visible = images.slice(0, 12);
  const remaining = images.length - visible.length;

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer?.files?.length) onPickFiles(event.dataTransfer.files);
  }

  return (
    <>
      <label
        className={`dropzone${dragging ? " drag" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          onChange={(event) => {
            if (event.target.files?.length) onPickFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <span className="upload-icon" aria-hidden="true">
          ↑
        </span>
        <strong>Kéo thả ảnh vào đây</strong>
        <span>
          hoặc <u>chọn ảnh từ máy tính</u>
        </span>
      </label>

      <div className="file-bar">
        <span className="file-summary">
          {images.length
            ? `${images.length} ảnh đã chọn · ${totalMb.toFixed(1)} MB`
            : "Chưa có ảnh nào được chọn"}
        </span>
        <div className="file-actions">
          {images.length ? (
            <>
              <button type="button" className="text-button" onClick={onClear}>
                Xóa tất cả
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => inputRef.current?.click()}
              >
                Chọn lại
              </button>
            </>
          ) : null}
        </div>
      </div>

      {images.length ? (
        <div className="thumb-grid">
          {visible.map((image, index) => (
            <button
              key={image.url}
              type="button"
              className={`thumb${index === previewIndex ? " active" : ""}`}
              onClick={() => onSelect(index)}
              title={image.file.name}
              aria-label={`Xem ảnh ${index + 1}: ${image.file.name}`}
            >
              <img src={image.url} alt="" loading="lazy" />
            </button>
          ))}
          {remaining > 0 ? (
            <span className="thumb-more">+{remaining}</span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
