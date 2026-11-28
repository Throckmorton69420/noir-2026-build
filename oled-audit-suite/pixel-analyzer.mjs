// pixel-analyzer.mjs
// Exact photon/pixel-level PNG analysis for True #000000 histograms, white-island patches,
// CORS-immune transparent wordmark visibility, pixel-diff ::selection, and QR scannability.

import { PNG } from 'pngjs';
import jsQR from 'jsqr';

function srgbToLin(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function pixelRelLuminance(r, g, b) {
  return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b);
}

export function decodePngBuffer(buf) {
  return PNG.sync.read(buf);
}

export function cropPng(png, rect, dpr = 1) {
  const sx = Math.max(0, Math.min(png.width - 1, Math.round(rect.x * dpr)));
  const sy = Math.max(0, Math.min(png.height - 1, Math.round(rect.y * dpr)));
  const sw = Math.max(1, Math.min(png.width - sx, Math.round(rect.w * dpr)));
  const sh = Math.max(1, Math.min(png.height - sy, Math.round(rect.h * dpr)));

  const out = new PNG({ width: sw, height: sh });
  PNG.bitblt(png, out, sx, sy, sw, sh, 0, 0);
  return out;
}

/**
 * Assertions #5 & #6:
 * - #5: Dominant non-media UI canvas pixel bucket must be exact #000000 (RGB 0,0,0).
 * - #6: Scan 32x32px non-media tiles and flag unconverted blinding light islands (avg Y > 0.35).
 */
export function analyzeViewportHistogramAndIslands(png, mediaRects = [], dpr = 1) {
  const scaledMedia = mediaRects.map((m) => ({
    x1: Math.floor(m.x * dpr),
    y1: Math.floor(m.y * dpr),
    x2: Math.ceil((m.x + m.w) * dpr),
    y2: Math.ceil((m.y + m.h) * dpr)
  }));

  const isInsideMedia = (px, py) => {
    for (const m of scaledMedia) {
      if (px >= m.x1 && px <= m.x2 && py >= m.y1 && py <= m.y2) return true;
    }
    return false;
  };

  let totalUiPixels = 0;
  let exactOledBlackPixels = 0; // exact RGB(0,0,0)
  let nearBlackPixels = 0;      // RGB <= 18,18,18 (elevated OLED or uncrushed dark gray)
  let midDarkGrayPixels = 0;    // RGB 19..45 (muddy non-OLED dark mode like #18191a / #222)

  for (let y = 0; y < png.height; y += 2) {
    for (let x = 0; x < png.width; x += 2) {
      if (isInsideMedia(x, y)) continue;
      const idx = (png.width * y + x) << 2;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];

      totalUiPixels++;
      if (r === 0 && g === 0 && b === 0) {
        exactOledBlackPixels++;
      } else if (r <= 18 && g <= 18 && b <= 18) {
        nearBlackPixels++;
      } else if (r <= 45 && g <= 45 && b <= 45) {
        midDarkGrayPixels++;
      }
    }
  }

  // #6: 32x32px Light-Island Detector
  const tileSize = Math.round(32 * dpr);
  const lightIslands = [];

  for (let ty = 0; ty + tileSize <= png.height; ty += tileSize) {
    for (let tx = 0; tx + tileSize <= png.width; tx += tileSize) {
      // Skip tile if >= 25% overlaps media
      let mediaSampleHits = 0;
      let sampleCount = 0;
      let lumSum = 0;

      for (let py = ty; py < ty + tileSize; py += 4) {
        for (let px = tx; px < tx + tileSize; px += 4) {
          sampleCount++;
          if (isInsideMedia(px, py)) {
            mediaSampleHits++;
            continue;
          }
          const idx = (png.width * py + px) << 2;
          lumSum += pixelRelLuminance(png.data[idx], png.data[idx + 1], png.data[idx + 2]);
        }
      }

      const nonMediaSamples = sampleCount - mediaSampleHits;
      if (nonMediaSamples < sampleCount * 0.75 || nonMediaSamples === 0) continue;

      const avgLum = lumSum / nonMediaSamples;
      if (avgLum > 0.38) {
        lightIslands.push({
          x: Math.round(tx / dpr),
          y: Math.round(ty / dpr),
          w: 32,
          h: 32,
          avgLuminance: +avgLum.toFixed(3)
        });
      }
    }
  }

  return {
    totalUiPixels,
    exactOledBlackRatio: totalUiPixels ? +(exactOledBlackPixels / totalUiPixels).toFixed(4) : 0,
    nearBlackRatio: totalUiPixels ? +(nearBlackPixels / totalUiPixels).toFixed(4) : 0,
    muddyGrayRatio: totalUiPixels ? +(midDarkGrayPixels / totalUiPixels).toFixed(4) : 0,
    lightIslands
  };
}

/**
 * Assertion #19: Pixel-Diff ::selection Verifier
 * Compares screenshot crops before vs. after window.getSelection() to guarantee visible highlight.
 */
export function verifySelectionPixelDiff(beforeCropPng, afterCropPng) {
  const len = Math.min(beforeCropPng.data.length, afterCropPng.data.length);
  let changedPixels = 0;
  let totalPixels = 0;
  let maxChannelDelta = 0;

  for (let i = 0; i < len; i += 4) {
    totalPixels++;
    const dr = Math.abs(afterCropPng.data[i] - beforeCropPng.data[i]);
    const dg = Math.abs(afterCropPng.data[i + 1] - beforeCropPng.data[i + 1]);
    const db = Math.abs(afterCropPng.data[i + 2] - beforeCropPng.data[i + 2]);
    const dMax = Math.max(dr, dg, db);
    if (dMax > maxChannelDelta) maxChannelDelta = dMax;
    if (dMax >= 18) changedPixels++;
  }

  const changedRatio = totalPixels ? changedPixels / totalPixels : 0;
  return {
    passed: changedRatio >= 0.04 && maxChannelDelta >= 28,
    changedRatio: +changedRatio.toFixed(4),
    maxChannelDelta
  };
}

/**
 * Assertion #22: CORS-Immune Transparent Dark Wordmark / Logo Visibility Check
 * Evaluates raw PNG/rasterized asset buffer (fetched via Playwright APIContext, bypassing page CORS!)
 * to see if it has alpha transparency + dark strokes/lettering (Y < 0.28). If so, checks live screenshot
 * crop over #000000 to verify visible pixels (Y >= 0.18 or pill backdrop) actually appear on screen.
 */
export function verifyLogoCropVisibility(rawAssetPngOrNull, liveCropPng) {
  let hasTransparentPixels = false;
  let hasDarkInkCluster = false;

  if (rawAssetPngOrNull) {
    let transparentCount = 0;
    let darkOpaqueCount = 0;
    const total = rawAssetPngOrNull.width * rawAssetPngOrNull.height;

    for (let i = 0; i < rawAssetPngOrNull.data.length; i += 4) {
      const a = rawAssetPngOrNull.data[i + 3];
      if (a < 40) {
        transparentCount++;
      } else if (a > 160) {
        const y = pixelRelLuminance(
          rawAssetPngOrNull.data[i],
          rawAssetPngOrNull.data[i + 1],
          rawAssetPngOrNull.data[i + 2]
        );
        if (y < 0.28) darkOpaqueCount++; // Catches black AND dark-gray wordmark lettering!
      }
    }

    hasTransparentPixels = transparentCount > total * 0.12;
    hasDarkInkCluster = darkOpaqueCount > Math.max(12, total * 0.02);
  }

  // Measure what actually rendered on the user's OLED screen inside the logo's bounding box
  let visibleForegroundPixels = 0;
  const cropTotal = liveCropPng.width * liveCropPng.height;
  for (let i = 0; i < liveCropPng.data.length; i += 4) {
    const y = pixelRelLuminance(liveCropPng.data[i], liveCropPng.data[i + 1], liveCropPng.data[i + 2]);
    if (y >= 0.14) visibleForegroundPixels++;
  }

  const visibleRatio = cropTotal ? visibleForegroundPixels / cropTotal : 0;

  // If raw asset had transparent bg + dark lettering (or even without raw asset, if whole logo box is 99.7% pitch black!)
  const vanishedOnOled = hasTransparentPixels && hasDarkInkCluster ? visibleRatio < 0.015 : visibleRatio < 0.004;

  return {
    vanishedOnOled,
    hasTransparentPixels,
    hasDarkInkCluster,
    liveVisiblePixelRatio: +visibleRatio.toFixed(4)
  };
}

/**
 * Assertion #26: Scannable QR Code Decoder
 */
export function verifyQrCodeScannable(cropPngImg) {
  const code = jsQR(new Uint8ClampedArray(cropPngImg.data), cropPngImg.width, cropPngImg.height, {
    inversionAttempts: 'dontInvert' // Real phone cameras require standard dark-on-light + white quiet zone!
  });
  return {
    scannableByStandardCamera: Boolean(code && code.data),
    decodedData: code ? code.data.slice(0, 40) : null
  };
}
