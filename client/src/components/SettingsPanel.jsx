import { useRef } from "react";

function RangeField({ id, label, value, suffix = "%", min, max, onChange }) {
  return (
    <label className="field" htmlFor={id}>
      <span>
        {label} <b>{value}{suffix}</b>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export default function SettingsPanel({ options, logo, onChange, onLogoChange }) {
  const logoInputRef = useRef(null);

  return (
    <>
      <div className="mode-switch" role="radiogroup" aria-label="Loại watermark">
        {[
          { value: "text", label: "Watermark chữ" },
          { value: "logo", label: "Watermark logo" },
        ].map((item) => (
          <label
            key={item.value}
            className={options.mode === item.value ? "active" : ""}
          >
            <input
              type="radio"
              name="mode"
              value={item.value}
              checked={options.mode === item.value}
              onChange={() => onChange({ mode: item.value })}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      {options.mode === "text" ? (
        <div className="options-grid">
          <label className="field full" htmlFor="watermarkText">
            <span>Nội dung watermark</span>
            <input
              id="watermarkText"
              type="text"
              placeholder="Ví dụ: © Your Brand 2026"
              value={options.text}
              maxLength={100}
              onChange={(event) => onChange({ text: event.target.value })}
            />
          </label>

          <label className="field" htmlFor="color">
            <span>Màu chữ</span>
            <div className="color-control">
              <input
                id="color"
                type="color"
                value={options.color}
                onChange={(event) => onChange({ color: event.target.value })}
              />
              <span>{options.color}</span>
            </div>
          </label>

          <RangeField
            id="textScale"
            label="Kích thước chữ"
            value={options.textScale}
            min={2}
            max={15}
            onChange={(value) => onChange({ textScale: value })}
          />
        </div>
      ) : (
        <div className="options-grid">
          <div className="field full">
            <span>Logo (PNG nền trong suốt được khuyến nghị)</span>
            <div className="logo-row">
              <input
                ref={logoInputRef}
                id="logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onLogoChange(file);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                className="secondary"
                onClick={() => logoInputRef.current?.click()}
              >
                {logo ? "Đổi logo" : "Chọn logo"}
              </button>
              {logo ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onLogoChange(null)}
                >
                  Bỏ logo
                </button>
              ) : null}
            </div>
          </div>

          <div className="logo-preview full">
            {logo ? (
              <img src={logo.dataUrl} alt="Logo đã chọn" />
            ) : (
              "Chưa chọn logo"
            )}
          </div>

          <RangeField
            id="logoScale"
            label="Kích thước logo"
            value={options.logoScale}
            min={5}
            max={60}
            onChange={(value) => onChange({ logoScale: value })}
          />
        </div>
      )}

      <div className="repeat-card">
        <label className="repeat-toggle" htmlFor="repeat">
          <input
            id="repeat"
            type="checkbox"
            checked={options.repeat}
            onChange={(event) => onChange({ repeat: event.target.checked })}
          />
          <span>
            <strong>Lặp watermark phủ toàn bộ ảnh</strong>
            <small>Rải chữ hoặc logo thành nhiều hàng trên toàn bộ hình.</small>
          </span>
        </label>

        {options.repeat ? (
          <div className="repeat-settings">
            <RangeField
              id="tileSpacing"
              label="Khoảng cách / mật độ"
              value={options.tileSpacing}
              min={8}
              max={45}
              onChange={(value) => onChange({ tileSpacing: value })}
            />
            <RangeField
              id="tileAngle"
              label="Góc nghiêng"
              value={options.tileAngle}
              suffix="°"
              min={-60}
              max={60}
              onChange={(value) => onChange({ tileAngle: value })}
            />
          </div>
        ) : null}
      </div>

      <div className="options-grid lower-grid">
        {!options.repeat ? (
          <label className="field" htmlFor="position">
            <span>Vị trí</span>
            <select
              id="position"
              value={options.position}
              onChange={(event) => onChange({ position: event.target.value })}
            >
              <option value="bottom-right">Góc dưới bên phải</option>
              <option value="bottom-left">Góc dưới bên trái</option>
              <option value="top-right">Góc trên bên phải</option>
              <option value="top-left">Góc trên bên trái</option>
              <option value="center">Chính giữa</option>
              <option value="custom">Tùy chỉnh (kéo trên ảnh)</option>
            </select>
          </label>
        ) : null}

        <RangeField
          id="opacity"
          label="Độ mờ"
          value={options.opacity}
          min={5}
          max={100}
          onChange={(value) => onChange({ opacity: value })}
        />

        {!options.repeat ? (
          <RangeField
            id="margin"
            label="Lề ảnh"
            value={options.margin}
            min={0}
            max={30}
            onChange={(value) => onChange({ margin: value })}
          />
        ) : null}
      </div>
    </>
  );
}
