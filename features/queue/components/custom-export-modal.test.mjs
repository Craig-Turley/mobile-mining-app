import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

// Exercise the real live-query adapter; only Drizzle's native subscription is replaced.
async function mount(kind, initialId = null) {
  const rt = hookRuntime();
  let visible = false;
  let result = { data: [], error: null, updatedAt: new Date(0) };
  let tree;
  const events = [];
  const query = rt.load(new URL('../../../db/hooks/use-query.ts', import.meta.url));
  const liveQuery = rt.load(new URL('../../../db/hooks/use-app-live-query.ts', import.meta.url), {
    'drizzle-orm/expo-sqlite': {
      useLiveQuery(query, deps) {
        assert.equal(query, kind);
        assert.deepEqual(deps, []);
        return result;
      },
    },
  });
  const imports = {
    'react-native': Object.fromEntries(
      ['ActivityIndicator', 'Modal', 'Pressable', 'ScrollView', 'Text', 'View'].map((name) => [
        name,
        name,
      ])
    ),
    '@/components/ui/button': { Button: 'Button' },
    '@/db/features/decks/decks.queries': { allDecksQuery: () => 'deck' },
    '@/db/features/models/models.queries': { allModelsQuery: () => 'model' },
    '@/db/hooks/use-query': query,
    '@/db/hooks/use-app-live-query': liveQuery,
    '@/theme/theme-provider': {
      useAppTheme: () => ({ colors: { foreground: '#333', primary: '#f00' } }),
    },
    '@expo/vector-icons': { Ionicons: 'Icon' },
  };
  const Component =
    kind === 'deck'
      ? rt.load(new URL('./custom-export-modal.tsx', import.meta.url), imports).CustomExportModal
      : rt.load(
          new URL('../../video-player/components/custom-add-modal.tsx', import.meta.url),
          imports
        ).CustomAddModal;
  const props = () => ({
    visible,
    initialDeckApplicationId: initialId,
    initialModelApplicationId: initialId,
    onClose: () => {
      events.push('close');
      visible = false;
    },
    onSubmit: async (id) => {
      events.push(id);
    },
  });
  tree = rt.mount(Component, props());
  async function flush() {
    tree = rt.render(props());
  }
  function nodes(node, type) {
    if (Array.isArray(node)) return node.flatMap((child) => nodes(child, type));
    if (!React.isValidElement(node)) return [];
    return [...(node.type === type ? [node] : []), ...nodes(node.props.children, type)];
  }
  function text(node) {
    if (Array.isArray(node)) return node.map(text).join('');
    if (React.isValidElement(node)) return text(node.props.children);
    return typeof node === 'string' ? node : '';
  }
  return {
    events,
    flush,
    text: () => text(tree),
    visible: () => tree.props.visible,
    records(value) {
      result = { data: value, error: null, updatedAt: new Date() };
      tree = rt.render(props());
    },
    error(value) {
      result = { ...result, error: value };
      tree = rt.render(props());
    },
    loading() {
      result = { data: [], error: null, updatedAt: undefined };
      tree = rt.render(props());
    },
    async open() {
      visible = true;
      await flush();
    },
    async close() {
      visible = false;
      await flush();
    },
    button(label) {
      return nodes(tree, 'Button').find((node) => text(node) === label).props;
    },
    option(name) {
      return nodes(tree, 'Pressable').find(
        (node) => node.props.accessibilityState && text(node).includes(name)
      ).props;
    },
  };
}

const deck = (id, name) => ({ applicationId: id, deckFormData: { name } });
const model = (id, name) => ({ applicationId: id, modelFormData: { name } });

test('export reflects live deck updates and submits the selected destination deck', async () => {
  const modal = await mount('deck');
  assert.equal(modal.visible(), false);
  await modal.open();
  assert.ok(modal.text().includes('No decks are available'));
  assert.ok(!modal.text().includes('No models'));
  assert.equal(modal.button('Export').disabled, true);
  await modal.close();
  modal.records([deck(10, 'Test deck'), deck(20, 'Another deck')]);
  await modal.open();
  assert.equal(modal.visible(), true);
  assert.ok(modal.text().includes('Test deck'));
  assert.equal(modal.option('Test deck').accessibilityState.selected, true);
  modal.option('Another deck').onPress();
  await modal.flush();
  assert.equal(modal.option('Another deck').accessibilityState.selected, true);
  assert.equal(modal.button('Export').disabled, false);
  await modal.button('Export').onPress();
  await modal.flush();
  assert.deepEqual(modal.events, ['close', 20]);
});

test('export defaults are validated against fresh results and query failures are not shown as empty decks', async () => {
  const modal = await mount('deck', 20);
  modal.records([deck(10, 'First'), deck(20, 'Default')]);
  await modal.open();
  assert.equal(modal.option('Default').accessibilityState.selected, true);
  await modal.close();
  modal.records([deck(30, 'Replacement')]);
  await modal.open();
  assert.equal(modal.option('Replacement').accessibilityState.selected, true);
  await modal.close();
  modal.error(new Error('Database unavailable'));
  await modal.open();
  assert.ok(modal.text().includes('Could not load decks'));
  assert.ok(modal.text().includes('Database unavailable'));
  assert.ok(!modal.text().includes('No decks are available'));
  assert.equal(modal.button('Export').disabled, true);
  await modal.button('Export').onPress();
  assert.deepEqual(modal.events, []);
});

test('Add reflects live model updates instead of retaining the initial empty list', async () => {
  const modal = await mount('model', 99);
  await modal.open();
  assert.ok(modal.text().includes('No models are available'));
  modal.records([model(7, 'Registered model'), model(8, 'Other model')]);
  assert.equal(modal.visible(), true);
  assert.equal(modal.option('Registered model').accessibilityState.selected, true);
  modal.option('Other model').onPress();
  await modal.flush();
  await modal.button('Add').onPress();
  await modal.flush();
  assert.deepEqual(modal.events, [8, 'close']);
});

test('loading live queries do not show empty states or permit submissions', async () => {
  for (const kind of ['deck', 'model']) {
    const modal = await mount(kind);
    modal.loading();
    await modal.open();
    assert.ok(!modal.text().includes(`No ${kind}s are available`));
    const button = modal.button(kind === 'deck' ? 'Export' : 'Add');
    assert.equal(button.disabled, true);
    await button.onPress();
    assert.deepEqual(modal.events, []);
  }
});
