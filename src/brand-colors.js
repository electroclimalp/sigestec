const FALLBACK_COLORS = ['#087F83', '#19344E', '#30A080', '#DCE4EA', '#F5F8FA'];

export function normalizeHexColor(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^#?([0-9a-f]{6})$/i);
  return match ? `#${match[1].toUpperCase()}` : null;
}

const rgbToHex = (r, g, b) => `#${[r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const rgbDistance = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

function saturation(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
}

function mix(hexA, hexB, amount) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return rgbToHex(a.r + (b.r - a.r) * amount, a.g + (b.g - a.g) * amount, a.b + (b.b - a.b) * amount);
}

/** Extracts representative colors from ImageData. Transparent pixels are ignored;
 * neutral backgrounds receive less weight when the image contains chromatic content. */
export function extractBrandPalette(imageData) {
  if (!imageData?.data || !imageData.width || !imageData.height) return [...FALLBACK_COLORS];
  const data = imageData.data;
  const stride = Math.max(1, Math.floor((imageData.width * imageData.height) / 18000));
  const pixels = [];
  let hasChromatic = false;
  for (let p = 0, index = 0; p < data.length; p += 4 * stride, index++) {
    const alpha = data[p + 3] / 255;
    if (alpha < 0.18) continue;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const sat = saturation(r, g, b);
    if (sat > 0.20 && Math.max(r, g, b) > 42 && Math.min(r, g, b) < 238) hasChromatic = true;
    pixels.push({ r, g, b, sat, alpha, luminance: 0.2126 * r + 0.7152 * g + 0.0722 * b });
  }
  if (!pixels.length) return [...FALLBACK_COLORS];

  const buckets = new Map();
  for (const px of pixels) {
    // 5-bit RGB bins reduce antialiasing noise while preserving distinct brand hues.
    const key = [px.r >> 3, px.g >> 3, px.b >> 3].join(':');
    const item = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0, sat: 0, weight: 0 };
    item.r += px.r; item.g += px.g; item.b += px.b; item.count++; item.sat += px.sat;
    const neutralPenalty = hasChromatic && (px.sat < 0.34 || px.luminance > 246 || px.luminance < 12) ? 0.035 : 1;
    item.weight += px.alpha * (0.20 + px.sat * px.sat * 3.0) * neutralPenalty;
    buckets.set(key, item);
  }

  const candidates = [...buckets.values()].map(item => ({
    r: item.r / item.count, g: item.g / item.count, b: item.b / item.count,
    score: item.weight, sat: item.sat / item.count, count: item.count
  })).sort((a, b) => b.score - a.score);

  const selected = [];
  for (const candidate of candidates) {
    if (selected.every(existing => rgbDistance(existing, candidate) >= 48)) selected.push(candidate);
    if (selected.length === 5) break;
  }
  // If a simple/monochrome logo has fewer than three distinct colors, retain its
  // available colors and complete the palette with stable neutral/brand defaults.
  for (const fallback of FALLBACK_COLORS.map(hexToRgb)) {
    if (selected.length >= 5) break;
    if (selected.every(existing => rgbDistance(existing, fallback) >= 35)) selected.push(fallback);
  }
  while (selected.length < 5) selected.push(hexToRgb(FALLBACK_COLORS[selected.length]));
  return selected.slice(0, 5).map(c => rgbToHex(c.r, c.g, c.b));
}

export function buildBrandPalette(colors, logo = '', detectedColors = colors) {
  const valid = (Array.isArray(colors) ? colors : []).map(normalizeHexColor).filter(Boolean);
  while (valid.length < 3) valid.push(FALLBACK_COLORS[valid.length]);
  const [main, secondary, accent] = valid;
  return {
    main, secondary, accent,
    soft: mix(main, '#FFFFFF', 0.86),
    deep: mix(main, '#10283D', 0.58),
    logo,
    detectedColors: (Array.isArray(detectedColors) ? detectedColors : colors).map(normalizeHexColor).filter(Boolean).slice(0, 8)
  };
}
