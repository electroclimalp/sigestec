import assert from 'node:assert/strict';
import { extractBrandPalette, buildBrandPalette, normalizeHexColor } from '../src/brand-colors.js';

function imageData(pixels, width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  pixels.forEach((rgba, i) => data.set(rgba, i * 4));
  return { data, width, height };
}

const logo = imageData([
  ...Array(20).fill([0, 48, 96, 255]),
  ...Array(18).fill([48, 168, 0, 255]),
  ...Array(12).fill([0, 112, 208, 255]),
  ...Array(30).fill([255, 255, 255, 0])
], 8, 10);
const colors = extractBrandPalette(logo);
assert.equal(colors.length, 5);
assert.ok(colors.some(c => c === '#003060' || c === '#003860'));
assert.ok(colors.some(c => c === '#30A800' || c === '#30A000'));
assert.ok(colors.every(c => /^#[0-9A-F]{6}$/.test(c)));

const complexBackground = imageData([
  ...Array(50).fill([245, 247, 250, 255]),
  ...Array(10).fill([0, 48, 96, 255]),
  ...Array(10).fill([48, 168, 0, 255]),
  ...Array(10).fill([0, 112, 208, 255]),
  ...Array(20).fill([230, 235, 240, 255])
], 10, 10);
const complexColors = extractBrandPalette(complexBackground);
assert.ok(complexColors.some(c => c.startsWith('#30')));
assert.ok(complexColors.some(c => c.startsWith('#00')));

const monochrome = imageData([...Array(20).fill([30, 30, 30, 255]), ...Array(20).fill([220, 220, 220, 255])], 8, 5);
assert.equal(extractBrandPalette(monochrome).length, 5);
assert.equal(normalizeHexColor('#30a800'), '#30A800');
assert.equal(normalizeHexColor('bad'), null);
const palette = buildBrandPalette(['#003060', '#30A800', '#0070D0'], 'data:image/png;base64,AA==');
assert.deepEqual([palette.main, palette.secondary, palette.accent], ['#003060', '#30A800', '#0070D0']);
console.log('brand-colors: OK');
