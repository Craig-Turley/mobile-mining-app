import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('./subtitles-player.tsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

function mount() {
  const slots = [];
  const timers = new Map();
  const scrolls = [];
  let cursor = 0;
  let timerId = 0;
  let effects = [];
  let list;
  let context;
  const imports = {
    react: {
      useRef(initial) {
        const index = cursor++;
        return (slots[index] ??= { current: initial });
      },
      useEffect(effect, deps) {
        const index = cursor++;
        const previous = slots[index];
        if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
        effects.push(() => {
          previous?.cleanup?.();
          slots[index] = { deps, cleanup: effect() };
        });
      },
    },
    'react-native': { View: 'View', FlatList: 'FlatList' },
    './subtitle': { default: 'Subtitle' },
    '../contexts/subtitles-context': { useSubtitlePlayerContext: () => context },
  };
  const module = { exports: {} };
  new vm.Script(
    `(function(require, module, exports, setTimeout, clearTimeout) { ${outputText}\n})`
  ).runInThisContext()(
    (name) => imports[name] ?? require(name),
    module,
    module.exports,
    (callback) => {
      timers.set(++timerId, callback);
      return timerId;
    },
    (id) => timers.delete(id)
  );

  return {
    scrolls,
    timers,
    render(currentIndex, subtitles) {
      context = { currentIndex, subtitles };
      cursor = 0;
      effects = [];
      list = module.exports.SubtitlesPlayer().props.children;
      list.props.ref.current = {
        scrollToIndex: (options) => scrolls.push({ type: 'index', ...options }),
        scrollToOffset: (options) => scrolls.push({ type: 'offset', ...options }),
      };
      for (const effect of effects) effect();
    },
    fail(index, averageItemLength = 80) {
      list.props.onScrollToIndexFailed({ index, averageItemLength, highestMeasuredFrameIndex: 0 });
    },
    retry() {
      const pending = [...timers.values()];
      timers.clear();
      for (const callback of pending) callback();
    },
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
    },
  };
}

const subtitles = Array.from({ length: 100 }, (_, id) => ({
  id,
  start: id,
  end: id + 1,
  text: 'Text',
}));

test('scrolls on active subtitle changes, not unchanged playback renders', () => {
  const player = mount();
  player.render(-1, subtitles);
  assert.equal(player.scrolls.length, 0);
  player.render(3, subtitles);
  assert.deepEqual(player.scrolls, [{ type: 'index', index: 3, animated: true, viewPosition: 0 }]);
  player.render(3, subtitles);
  assert.equal(player.scrolls.length, 1);
  player.render(70, subtitles);
  player.render(1, subtitles);
  assert.deepEqual(
    player.scrolls.map((scroll) => scroll.index),
    [3, 70, 1]
  );
});

test('ignores empty lists and out-of-range indices', () => {
  const player = mount();
  player.render(0, []);
  player.render(100, subtitles);
  assert.equal(player.scrolls.length, 0);
});

test('estimates an unmeasured offset and retries only once', () => {
  const player = mount();
  player.render(70, subtitles);
  player.fail(70);
  assert.deepEqual(player.scrolls[1], { type: 'offset', offset: 5600, animated: false });
  player.retry();
  assert.equal(player.scrolls[2].index, 70);
  player.fail(70);
  assert.equal(player.timers.size, 0);
  assert.equal(player.scrolls.length, 3);
});

test('cancels stale retries on index changes, subtitle replacement, and unmount', () => {
  const player = mount();
  player.render(70, subtitles);
  player.fail(70);
  player.render(1, subtitles);
  assert.equal(player.timers.size, 0);
  player.fail(70);
  assert.equal(player.timers.size, 0);
  player.fail(1);
  player.render(1, [...subtitles]);
  assert.equal(player.timers.size, 0);
  player.fail(1);
  player.unmount();
  assert.equal(player.timers.size, 0);
});
