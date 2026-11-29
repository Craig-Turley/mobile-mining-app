import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('./use-subtitles.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const module = { exports: {} };
const execute = new vm.Script(
  `(function(require, module, exports) { ${outputText}\n})`
).runInThisContext();
execute(require, module, module.exports);
const { findCurrentSubtitleIndex } = module.exports;

const subtitles = [
  { id: 1, start: 10, end: 15, text: 'Previous' },
  { id: 2, start: 15.76, end: 20.8, text: 'Selected' },
  { id: 3, start: 20.8, end: 25, text: 'Next' },
];

test('selects the requested subtitle despite native timestamp conversion', () => {
  assert.equal(findCurrentSubtitleIndex(subtitles, 15.759999999664723), 1);
});

test('preserves millisecond boundaries', () => {
  assert.equal(findCurrentSubtitleIndex(subtitles, 15.759), 0);
  assert.equal(findCurrentSubtitleIndex(subtitles, 15.76), 1);
  assert.equal(findCurrentSubtitleIndex(subtitles, 20.799), 1);
  assert.equal(findCurrentSubtitleIndex(subtitles, 20.8), 2);
});

test('handles positions outside the subtitle range and empty subtitles', () => {
  assert.equal(findCurrentSubtitleIndex(subtitles, 9), -1);
  assert.equal(findCurrentSubtitleIndex(subtitles, 30), 2);
  assert.equal(findCurrentSubtitleIndex([], 15.76), -1);
});
