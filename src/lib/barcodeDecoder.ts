import { BrowserMultiFormatOneDReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

interface NativeDetectedBarcode {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<NativeDetectedBarcode[]>;
}

interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

const WANTED_NATIVE_FORMATS = [
  'code_128',
  'code_39',
  'ean_13',
  'ean_8',
  'itf',
  'qr_code',
  'data_matrix',
];

let cachedNativeDetectorPromise: Promise<NativeBarcodeDetector | null> | null = null;

async function getNativeBarcodeDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === 'undefined') return null;
  const Ctor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;

  if (!cachedNativeDetectorPromise) {
    cachedNativeDetectorPromise = (async () => {
      try {
        if (typeof Ctor.getSupportedFormats === 'function') {
          const supported = await Ctor.getSupportedFormats();
          const formats = WANTED_NATIVE_FORMATS.filter((f) => supported.includes(f));
          if (formats.length === 0) return null;
          return new Ctor({ formats });
        }
        return new Ctor({ formats: WANTED_NATIVE_FORMATS });
      } catch {
        return null;
      }
    })();
  }
  return cachedNativeDetectorPromise;
}

export function createIndustrialBarcodeReader(): BrowserMultiFormatOneDReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.ITF,
  ]);
  return new BrowserMultiFormatOneDReader(hints);
}

function tryDecodeOneDCanvas(
  reader: BrowserMultiFormatOneDReader,
  canvas: HTMLCanvasElement,
): string | null {
  try {
    const result = reader.decodeFromCanvas(canvas);
    const text = result.getText()?.trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function decodeCameraFrame(
  canvas: HTMLCanvasElement,
  reader: BrowserMultiFormatOneDReader,
): Promise<string | null> {
  const nativeDetector = await getNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const detected = await nativeDetector.detect(canvas);
      const hit = detected.find((d) => typeof d.rawValue === 'string' && d.rawValue.trim().length > 0);
      if (hit?.rawValue) return hit.rawValue.trim();
    } catch {
      // Fall back to ZXing 1D reader
    }
  }

  return tryDecodeOneDCanvas(reader, canvas);
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// GALIA / Odette multi-barcode label crop regions (full bands + isolated sub-zones)
const LABEL_CROP_REGIONS: CropRect[] = [
  // Full frame
  { x: 0, y: 0, w: 1, h: 1 },
  // 4 overlapping full-width horizontal bands
  { x: 0, y: 0.0, w: 1, h: 0.34 },
  { x: 0, y: 0.2, w: 1, h: 0.34 },
  { x: 0, y: 0.44, w: 1, h: 0.34 },
  { x: 0, y: 0.66, w: 1, h: 0.34 },
  // Targeted zones separating left/center/right GALIA barcodes from adjacent printed text
  { x: 0.25, y: 0.0, w: 0.55, h: 0.32 }, // Top N° produit (P)
  { x: 0.14, y: 0.2, w: 0.42, h: 0.32 }, // Quantity (Q)
  { x: 0.14, y: 0.42, w: 0.38, h: 0.32 }, // Supplier (V)
  { x: 0.14, y: 0.66, w: 0.44, h: 0.34 }, // Bottom-left N° confirmation
  { x: 0.56, y: 0.66, w: 0.44, h: 0.34 }, // Bottom-right N° lot (H)
];

function drawRegionToCanvas(
  img: HTMLImageElement,
  region: CropRect,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  enhancedContrast: boolean,
): boolean {
  const sx = Math.max(0, Math.floor(img.naturalWidth * region.x));
  const sy = Math.max(0, Math.floor(img.naturalHeight * region.y));
  const sw = Math.max(40, Math.min(img.naturalWidth - sx, Math.floor(img.naturalWidth * region.w)));
  const sh = Math.max(40, Math.min(img.naturalHeight - sy, Math.floor(img.naturalHeight * region.h)));
  if (sw < 40 || sh < 40) return false;

  // Upscale smaller crops slightly so 1D bar widths have clear quiet pixels
  const targetMax = 1400;
  const scale = sw < 700 ? Math.min(2, 900 / sw) : sw > targetMax ? targetMax / sw : 1;
  canvas.width = Math.max(40, Math.round(sw * scale));
  canvas.height = Math.max(40, Math.round(sh * scale));

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (enhancedContrast && 'filter' in ctx) {
    ctx.filter = 'grayscale(1) contrast(1.65) brightness(1.05)';
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.restore();
  return true;
}

export async function decodeLabelPhoto(
  img: HTMLImageElement,
  reader: BrowserMultiFormatOneDReader,
): Promise<string[]> {
  const foundCodes = new Set<string>();
  const nativeDetector = await getNativeBarcodeDetector();

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // 1. Native BarcodeDetector on full image (extracts multiple barcodes in one pass when supported)
  if (nativeDetector) {
    try {
      const hits = await nativeDetector.detect(img);
      for (const h of hits) {
        if (typeof h.rawValue === 'string' && h.rawValue.trim()) {
          foundCodes.add(h.rawValue.trim());
        }
      }
    } catch {
      // Ignore native detector failure on raw image element
    }
  }

  if (ctx && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // 2. Scan raw + contrast-enhanced crop regions with ZXing 1D (and native detector on enhanced crops)
    for (const enhanced of [false, true]) {
      for (const region of LABEL_CROP_REGIONS) {
        if (!drawRegionToCanvas(img, region, canvas, ctx, enhanced)) continue;

        if (nativeDetector && (enhanced || foundCodes.size === 0)) {
          try {
            const hits = await nativeDetector.detect(canvas);
            for (const h of hits) {
              if (typeof h.rawValue === 'string' && h.rawValue.trim()) {
                foundCodes.add(h.rawValue.trim());
              }
            }
          } catch {
            // Continue with ZXing 1D
          }
        }

        const code = tryDecodeOneDCanvas(reader, canvas);
        if (code) foundCodes.add(code);
      }

      // Skip heavy contrast pass if raw pass already found multiple codes
      if (!enhanced && foundCodes.size >= 3) break;
    }

    // 3. 90-degree rotated pass if photo was captured vertically and nothing matched yet
    if (foundCodes.size === 0) {
      const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      const rw = Math.round(img.naturalWidth * scale);
      const rh = Math.round(img.naturalHeight * scale);
      canvas.width = rh;
      canvas.height = rw;
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(Math.PI / 2);
      if ('filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.5)';
      ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
      ctx.restore();

      const rotatedCode = tryDecodeOneDCanvas(reader, canvas);
      if (rotatedCode) foundCodes.add(rotatedCode);
    }
  }

  return Array.from(foundCodes);
}
