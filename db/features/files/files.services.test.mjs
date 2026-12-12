import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function loadModule(relativePath, imports = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  const run = new vm.Script(
    `(function(require, module, exports) { ${outputText}\n})`
  ).runInThisContext();
  run((name) => imports[name] ?? require(name), module, module.exports);
  return module.exports;
}

const parser = loadModule('../../../lib/subtitles/subtitles.ts');
const validSrt = '1\n00:00:01,000 --> 00:00:03,000\nHello\n';

function validator(contents) {
  return loadModule('../../../lib/subtitles/validate-subtitle-file.ts', {
    'expo-file-system': {
      File: class {
        async text() {
          return contents;
        }
      },
    },
    './subtitles': parser,
  }).validateSubtitleFile;
}

const video = { uri: 'file:///video.mp4', name: 'video.mp4' };
const subtitle = { uri: 'file:///subtitle.srt', name: 'subtitle.srt' };

test('accepts a valid SRT file', async () => {
  const cues = await validator(validSrt)(subtitle);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].start, 1);
});

test('validates picker filenames for content URIs and falls back to the URI when unnamed', async () => {
  const validate = validator(validSrt);
  assert.equal((await validate({ name: 'captions.SRT', uri: 'content://documents/42' })).length, 1);
  assert.equal((await validate({ fileName: 'captions.srt', uri: 'file:///picker/42' })).length, 1);
  assert.equal((await validate({ uri: 'file:///captions.srt' })).length, 1);
  await assert.rejects(validate({ uri: 'file:///captions.txt' }), /SRT/);
  await assert.rejects(validate({ name: 'captions.txt', uri: 'content://documents/42' }), /SRT/);
});

test('rejects unsupported extensions, empty files, and invalid timing', async () => {
  await assert.rejects(validator(validSrt)({ ...subtitle, name: 'subtitle.txt' }), /SRT/);
  await assert.rejects(validator('')(subtitle), /valid start and end times/);
  await assert.rejects(validator('not subtitles')(subtitle), /valid start and end times/);
  await assert.rejects(
    validator('1\n00:00:03,000 --> 00:00:01,000\nHello\n')(subtitle),
    /valid start and end times/
  );
});

function service({ validationError, copyFailure, databaseFailure, missingVideo = false } = {}) {
  const copied = [];
  const deleted = [];
  const rows = [];
  let nextId = 0;
  const schema = { videos: { id: 'id' }, subtitles: {} };
  const db = {
    transaction(callback) {
      const previous = [...rows];
      try {
        const result = callback({
          select() {
            return {
              from() {
                return {
                  where() {
                    return { all: () => (missingVideo ? [] : [{ subtitleId: 1 }]) };
                  },
                };
              },
            };
          },
          insert(table) {
            return {
              values(value) {
                return {
                  run() {
                    if (databaseFailure && table === schema.videos)
                      throw new Error('database failed');
                    rows.push({ table, ...value });
                  },
                };
              },
            };
          },
          update() {
            return {
              set() {
                return {
                  where() {
                    return {
                      returning() {
                        return { all: () => (missingVideo ? [] : [{ id: 42 }]) };
                      },
                    };
                  },
                };
              },
            };
          },
        });
        assert.equal(result instanceof Promise, false, 'transaction must be synchronous');
        return result;
      } catch (error) {
        rows.splice(0, rows.length, ...previous);
        throw error;
      }
    },
  };
  const exports = loadModule('./files.services.ts', {
    '@/lib/file-system': {
      saveFile(file, directory) {
        if (copyFailure && directory === 'subtitles') throw new Error('copy failed');
        const localPath = `${directory}/${file.id}`;
        copied.push(localPath);
        return { localPath };
      },
      deleteFile: (path) => deleted.push(path),
    },
    './files.queries': {},
    '@/utils/id': { createLocalId: () => ++nextId },
    '@/db/app/client': { appDb: db },
    '@/db/app/schema': schema,
    'drizzle-orm': { eq: () => true },
    '@/lib/subtitles/validate-subtitle-file': {
      async validateSubtitleFile() {
        if (validationError) throw new Error('invalid subtitles');
      },
    },
  });
  return { ...exports, copied, deleted, rows, schema };
}

test('imports the subtitle and video with a required association', async () => {
  const app = service();
  const result = await app.insertVideo(video, subtitle);
  assert.equal(app.rows.length, 2);
  assert.equal(app.rows[0].table, app.schema.subtitles);
  assert.equal(app.rows[1].subtitleId, app.rows[0].id);
  assert.equal(result.subtitle_id, app.rows[0].id);
  assert.deepEqual(app.deleted, []);
});

test('invalid subtitles cause no file copies or database writes', async () => {
  const app = service({ validationError: true });
  await assert.rejects(app.insertVideo(video, subtitle), /invalid subtitles/);
  assert.deepEqual(app.copied, []);
  assert.deepEqual(app.rows, []);
});

test('subtitle copy failure cleans up the copied video', async () => {
  const app = service({ copyFailure: true });
  await assert.rejects(app.insertVideo(video, subtitle), /copy failed/);
  assert.deepEqual(app.deleted, app.copied);
  assert.deepEqual(app.rows, []);
});

test('database failure rolls back both rows and cleans up both files', async () => {
  const app = service({ databaseFailure: true });
  await assert.rejects(app.insertVideo(video, subtitle), /database failed/);
  assert.deepEqual(app.deleted, app.copied);
  assert.equal(app.deleted.length, 2);
  assert.deepEqual(app.rows, []);
});

test('replacement validates before copying or changing an association', async () => {
  const app = service({ validationError: true });
  await assert.rejects(app.insertSubtitle(42, subtitle), /invalid subtitles/);
  assert.deepEqual(app.copied, []);
  assert.deepEqual(app.rows, []);
});

test('replacement for a missing video rolls back and cleans up', async () => {
  const app = service({ missingVideo: true });
  await assert.rejects(app.insertSubtitle(42, subtitle), /not found/);
  assert.deepEqual(app.rows, []);
  assert.deepEqual(app.deleted, app.copied);
});
