import { useEffect, useMemo, useRef, useState } from "react";
import {
  fitInside,
  getSingleLayout,
  getTiledLayout,
  textFontSize,
  textOverlaySize,
} from "../../../shared/watermark-layout.js";
import { tileContentMarkup, tileSpriteSvg } from "../../../shared/svg.js";

export default function PreviewStage({
  image,
  index,
  total,
  options,
  logo,
  onChange,
  onPrev,
  onNext,
}) {
  const frameRef = useRef(null);
  const dragRef = useRef(null);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setNatural({ width: 0, height: 0 });
  }, [image.url]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return undefined;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setFrame({ width: rect.width, height: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [image.url]);

  const scale = natural.width ? frame.width / natural.width : 0;

  const overlay = useMemo(() => {
    if (!natural.width) return null;

    if (options.mode === "text") {
      const text = options.text.trim() || "Watermark";
      const fontSize = textFontSize(natural.width, natural.height, options);
      const size = textOverlaySize(text, fontSize);
      const maxWidth = natural.width * 0.75;
      const fit = size.width > maxWidth ? maxWidth / size.width : 1;
      return {
        kind: "text",
        text,
        color: options.color,
        width: size.width * fit,
        height: size.height * fit,
        fontSize: fontSize * fit,
      };
    }

    if (!logo) return { kind: "placeholder" };

    const size = fitInside(
      logo.width,
      logo.height,
      (natural.width * options.logoScale) / 100,
      natural.height * 0.3,
    );
    return { kind: "logo", width: size.width, height: size.height };
  }, [natural.width, natural.height, options, logo]);

  const placement = useMemo(() => {
    if (!overlay || overlay.kind === "placeholder") return null;
    return getSingleLayout({
      width: natural.width,
      height: natural.height,
      overlayWidth: overlay.width,
      overlayHeight: overlay.height,
      options,
    });
  }, [natural.width, natural.height, overlay, options]);

  const tiled = useMemo(() => {
    if (!options.repeat || !natural.width || !scale) return null;

    const layout = getTiledLayout({
      width: natural.width,
      height: natural.height,
      options,
    });

    let logoMark = null;
    if (options.mode === "logo") {
      if (!logo) return null;
      const size = fitInside(
        logo.width,
        logo.height,
        layout.logoWidth,
        layout.logoMaxHeight,
      );
      logoMark = {
        dataUri: logo.dataUrl,
        width: size.width,
        height: size.height,
      };
    }

    const content = tileContentMarkup({
      mode: options.mode,
      text: options.text.trim() || "Watermark",
      color: options.color,
      fontSize: layout.fontSize,
      tileWidth: layout.tileWidth,
      tileHeight: layout.tileHeight,
      opacity: layout.opacity,
      logo: logoMark,
    });

    const sprite = tileSpriteSvg({
      tileWidth: layout.tileWidth,
      tileHeight: layout.tileHeight,
      content,
    });

    return {
      url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sprite)}`,
      tileWidth: layout.tileWidth * scale,
      tileHeight: layout.tileHeight * scale,
      angle: layout.angle,
    };
  }, [options, logo, natural.width, natural.height, scale]);

  function handlePointerDown(event) {
    if (options.repeat) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = event.pointerId;
    setDragging(true);
  }

  function handlePointerMove(event) {
    if (dragRef.current !== event.pointerId) return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return;

    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    onChange({
      position: "custom",
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
    });
  }

  function handlePointerUp(event) {
    if (dragRef.current !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  const watermarkStyle = placement && scale
    ? {
        left: `${placement.left * scale}px`,
        top: `${placement.top * scale}px`,
        width: `${(overlay?.width || 0) * scale}px`,
        height: `${(overlay?.height || 0) * scale}px`,
        opacity: options.opacity / 100,
      }
    : undefined;

  return (
    <div className="preview-section">
      <div className="preview-heading">
        <div>
          <strong>Xem trước watermark</strong>
          <span>Kéo watermark trên ảnh để căn chỉnh, áp dụng cho toàn bộ ảnh.</span>
        </div>
        <div className="preview-nav">
          <button
            type="button"
            onClick={onPrev}
            disabled={total < 2}
            aria-label="Ảnh trước"
          >
            ‹
          </button>
          <span>
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={onNext}
            disabled={total < 2}
            aria-label="Ảnh tiếp theo"
          >
            ›
          </button>
        </div>
      </div>

      <div className="stage">
        <div className="stage-frame" ref={frameRef}>
          <img
            src={image.url}
            alt={image.file.name}
            draggable="false"
            onLoad={(event) =>
              setNatural({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />

          {options.repeat ? (
            tiled ? (
              <div
                className="tile-layer"
                style={{
                  backgroundImage: `url("${tiled.url}")`,
                  backgroundSize: `${tiled.tileWidth}px ${tiled.tileHeight}px`,
                  transform: `rotate(${tiled.angle}deg) scale(1.35)`,
                }}
              />
            ) : (
              <div className="overlay-hint">Chọn logo để xem trước</div>
            )
          ) : overlay?.kind === "placeholder" ? (
            <div className="overlay-hint">Chọn logo để xem trước</div>
          ) : overlay && watermarkStyle ? (
            <div
              className={`watermark${dragging ? " dragging" : ""}`}
              style={watermarkStyle}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              role="img"
              aria-label="Watermark có thể kéo để đổi vị trí"
            >
              {overlay.kind === "text" ? (
                <span style={{ fontSize: `${overlay.fontSize * scale}px`, color: overlay.color }}>
                  {overlay.text}
                </span>
              ) : (
                <img src={logo.dataUrl} alt="Logo watermark" draggable="false" />
              )}
            </div>
          ) : null}
        </div>
      </div>

      <p className="preview-tip">
        ✥ Kéo watermark trực tiếp trên ảnh. Vị trí và kích thước được áp dụng
        đồng nhất cho mọi ảnh.
      </p>
    </div>
  );
}
