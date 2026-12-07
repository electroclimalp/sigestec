import assert from 'node:assert/strict';
import vm from 'node:vm';
import { openDocumentPrintWindow, renderDocumentPrint } from '../src/document-engine.js';

let written = '';
const fakeDocument = {
  open() {},
  write(value) { written = value; },
  close() {},
  querySelector() { return { textContent: 'Documento de prueba' }; },
  title: ''
};
const fakeWindow = {
  history: { replaceState() {} },
  document: fakeDocument,
  location: { href: 'https://sigestec.example/' }
};
globalThis.window = {
  open() { return fakeWindow; },
  location: { href: 'https://sigestec.example/' }
};

const opened = openDocumentPrintWindow();
assert.equal(opened, fakeWindow);
assert.equal(renderDocumentPrint(fakeWindow, '<!doctype html><html><head><title>Prueba</title></head><body><h1>Informe</h1></body></html>'), true);
assert.match(written, /id="sp-paper"/);
assert.match(written, /id="sp-orientation"/);
assert.match(written, /id="sp-margin"/);
assert.match(written, /id="sp-print"/);
assert.match(written, /@page\{size:A4 portrait;margin:10mm\}/);
assert.doesNotMatch(written, /window\.onload\s*=.*window\.print/);
const scripts = [...written.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
assert.equal(scripts.length, 1, 'La vista de impresión debe incluir un único script de controles.');
new vm.Script(scripts[0]);
console.log('print-engine: OK');
