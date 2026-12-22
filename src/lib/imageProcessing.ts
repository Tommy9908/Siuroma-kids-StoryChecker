import type { CropRect } from "../types";

const TARGET_LONGEST_EDGE = 1920;
const WEBP_QUALITY = 0.82;

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀取圖片"));
    };
    image.src = url;
  });
}

export function is16x9(width: number, height: number, tolerance = 0.02): boolean {
  if (!width || !height) return false;
  const ratio = width / height;
  return Math.abs(ratio - 16 / 9) <= tolerance;
}

export function getCenterCrop(width: number, height: number): CropRect {
  const targetRatio = 16 / 9;
  let cropWidth = width;
  let cropHeight = cropWidth / targetRatio;
  if (cropHeight > height) {
    cropHeight = height;
    cropWidth = cropHeight * targetRatio;
  }
  return {
    x: (width - cropWidth) / 2,
    y: (height - cropHeight) / 2,
    width: cropWidth,
    height: cropHeight,
  };
}

export interface ProcessedImage {
  blob: Blob;
  width: number;
  height: number;
}

export async function processImage(
  file: File,
  crop?: CropRect,
): Promise<ProcessedImage> {
  const image = await loadImageFromFile(file);
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  const source = crop ?? getCenterCrop(naturalWidth, naturalHeight);

  let outputWidth = source.width;
  let outputHeight = source.height;
  const scale = Math.min(1, TARGET_LONGEST_EDGE / Math.max(outputWidth, outputHeight));
  outputWidth = Math.max(1, Math.round(outputWidth * scale));
  outputHeight = Math.max(1, Math.round(outputHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("無法建立 Canvas Context");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("圖片轉換 WebP 失敗"));
      },
      "image/webp",
      WEBP_QUALITY,
    );
  });

  return { blob, width: outputWidth, height: outputHeight };
}
