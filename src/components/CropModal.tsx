import { useEffect, useRef, useState } from "react";
import type { CropRect } from "../types";
import { getCenterCrop } from "../lib/imageProcessing";

const MAX_DISPLAY_WIDTH = 720;

interface DragState {
  startX: number;
  startY: number;
  rectStartX: number;
  rectStartY: number;
}

export function CropModal({
  file,
  onCancel,
  onConfirm,
}: {
  file: File;
  onCancel: () => void;
  onConfirm: (crop: CropRect) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const rectRef = useRef<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      imageRef.current = image;
      const displayWidth = Math.min(MAX_DISPLAY_WIDTH, image.naturalWidth);
      const scale = displayWidth / image.naturalWidth;
      const displayHeight = image.naturalHeight * scale;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = displayWidth;
        canvas.height = displayHeight;
      }
      const natural = getCenterCrop(image.naturalWidth, image.naturalHeight);
      rectRef.current = {
        x: natural.x * scale,
        y: natural.y * scale,
        width: natural.width * scale,
        height: natural.height * scale,
      };
      setReady(true);
      draw();
    };
    image.src = URL.createObjectURL(file);
    return () => {
      active = false;
    };
  }, [file]);

  function draw() {
    const canvas = canvasRef.current;
    const image = imageRef.current;
    if (!canvas || !image) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const rect = rectRef.current;
    ctx.fillStyle = "rgba(48, 37, 29, 0.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    ctx.clip();
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
  }

  function pointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    dragRef.current = {
      startX: x,
      startY: y,
      rectStartX: rectRef.current.x,
      rectStartY: rectRef.current.y,
    };
    canvas.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const drag = dragRef.current;
    const rect = rectRef.current;
    rect.x = clamp(drag.rectStartX + (x - drag.startX), 0, canvas.width - rect.width);
    rect.y = clamp(drag.rectStartY + (y - drag.startY), 0, canvas.height - rect.height);
    draw();
  }

  function pointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    dragRef.current = null;
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) {
      canvasRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function confirm() {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas) return;
    const scale = image.naturalWidth / canvas.width;
    const rect = rectRef.current;
    onConfirm({
      x: rect.x * scale,
      y: rect.y * scale,
      width: rect.width * scale,
      height: rect.height * scale,
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <div className="modal">
        <div className="modal-head">
          <h3>裁切為 16:9</h3>
          <button className="icon-btn" onClick={onCancel}>✕</button>
        </div>
        <p style={{ color: "var(--muted)" }}>拖動白色框調整裁切位置，完成後按「套用裁切」。</p>
        <div style={{ overflow: "auto", textAlign: "center" }}>
          <canvas
            ref={canvasRef}
            style={{ maxWidth: "100%", cursor: "move", touchAction: "none" }}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
          />
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn btn-ghost" onClick={onCancel}>取消</button>
          <button className="btn" disabled={!ready} onClick={confirm}>套用裁切</button>
        </div>
      </div>
    </div>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
