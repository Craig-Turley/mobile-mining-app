import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import SQLite from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(relative, imports = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const module = { exports: {} };
  new vm.Script(`(function(require, module, exports) { ${outputText}\n})`).runInThisContext()(
    (name) => imports[name] ?? require(name),
    module,
    module.exports
  );
  return module.exports;
}

function setup(t) {
  const sqlite = new SQLite(':memory:');
  t.after(() => sqlite.close());
  const journal = JSON.parse(
    readFileSync(new URL('../../../drizzle/app/meta/_journal.json', import.meta.url), 'utf8')
  );
  for (const { tag } of journal.entries) {
    sqlite.exec(readFileSync(new URL(`../../../drizzle/app/${tag}.sql`, import.meta.url), 'utf8'));
  }
  sqlite.pragma('foreign_keys = ON');
  const schema = load('../../app/schema/files.ts');
  const appDb = drizzle(sqlite, { schema });
  const deleted = [];
  const files = {
    saveFile: ({ id }, folder) => ({ localPath: `${folder}/${id}` }),
    deleteFile: (path) => deleted.push(path),
  };
  const imports = {
    '@/db/app/client': { appDb },
    '@/db/app/schema': schema,
    '@/lib/file-system': files,
  };
  const queries = load('./files.queries.ts', imports);
  let id = 0;
  const services = load('./files.services.ts', {
    ...imports,
    './files.queries': queries,
    '@/utils/id': { createLocalId: () => ++id },
    '@/lib/subtitles/validate-subtitle-file': { validateSubtitleFile: async () => {} },
  });
  return { sqlite, schema, appDb, services, queries, deleted };
}

const videoFile = { name: 'Video', uri: 'video' };
const subtitleFile = { name: 'Subtitles', uri: 'subtitles' };

test('requires a unique, valid subtitle for each video', async (t) => {
  const { services, appDb, schema, sqlite } = setup(t);
  const video = await services.insertVideo(videoFile, subtitleFile);
  assert.throws(() =>
    appDb
      .insert(schema.videos)
      .values({ id: 99, name: 'Other', relativePath: 'other', subtitleId: video.subtitle_id })
      .run()
  );
  assert.throws(() =>
    sqlite
      .prepare('INSERT INTO videos (id, name, relative_path, subtitle_id) VALUES (99, ?, ?, NULL)')
      .run('Other', 'other')
  );
  assert.throws(() =>
    appDb
      .insert(schema.videos)
      .values({ id: 99, name: 'Other', relativePath: 'other', subtitleId: 999 })
      .run()
  );
});

test('replacement removes the old row and file; deletion removes the replacement', async (t) => {
  const { services, queries, deleted, sqlite } = setup(t);
  const video = await services.insertVideo(videoFile, subtitleFile);
  const [old] = await queries.subtitleByIdQuery(video.subtitle_id);
  const replacement = await services.insertSubtitle(video.id, subtitleFile);
  assert.equal((await queries.videoByIdQuery(video.id))[0].subtitle_id, replacement.id);
  assert.deepEqual(await queries.subtitleByIdQuery(old.id), []);
  assert.ok(deleted.includes(old.relative_path));
  assert.ok(!deleted.includes(replacement.relative_path));
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM subtitles').get().count, 1);
  await services.deleteVideo(video.id);
  assert.ok(deleted.includes(replacement.relative_path));
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM subtitles').get().count, 0);
});

test('failed replacement retains the original row and file and cleans up the new file', async (t) => {
  const { services, queries, sqlite, deleted } = setup(t);
  const video = await services.insertVideo(videoFile, subtitleFile);
  const [old] = await queries.subtitleByIdQuery(video.subtitle_id);
  sqlite.exec(
    "CREATE TRIGGER reject_replacement BEFORE UPDATE ON videos BEGIN SELECT RAISE(ABORT, 'Rejected'); END;"
  );
  await assert.rejects(services.insertSubtitle(video.id, subtitleFile));
  assert.equal((await queries.videoByIdQuery(video.id))[0].subtitle_id, old.id);
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM subtitles').get().count, 1);
  assert.ok(!deleted.includes(old.relative_path));
  assert.deepEqual(deleted, ['subtitles/3']);
});
