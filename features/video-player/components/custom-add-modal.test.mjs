import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!React.isValidElement(node)) return [];
  return [node, ...nodes(node.props.children)];
}

test('model selections reset on reopening and refresh, and invalid defaults fall back safely', async () => {
  const rt = hookRuntime();
  let models = [
    { applicationId: 1, modelFormData: { name: 'First' } },
    { applicationId: 2, modelFormData: { name: 'Second' } },
  ];
  const submissions = [];
  const { CustomAddModal } = rt.load(new URL('./custom-add-modal.tsx', import.meta.url), {
    'react-native': Object.fromEntries(
      ['ActivityIndicator', 'Modal', 'Pressable', 'ScrollView', 'Text', 'View'].map((name) => [
        name,
        name,
      ])
    ),
    '@/components/ui/button': { Button: 'Button' },
    '@/db/features/models/models.queries': { allModelsQuery: () => ({}) },
    '@/db/hooks/use-app-live-query': {
      useAppLiveQuery: () => ({ data: models, isLoading: false, error: null }),
    },
    '@/db/hooks/use-query': { NOPQueryMapper: (v) => v },
    '@/theme/theme-provider': { useAppTheme: () => ({ colors: {} }) },
    '@expo/vector-icons': { Ionicons: 'Icon' },
  });
  const props = {
    visible: true,
    initialModelApplicationId: 2,
    onClose() {},
    onSubmit: (id) => submissions.push(id),
  };
  const options = (tree) =>
    nodes(tree).filter((node) => 'selected' in (node.props.accessibilityState ?? {}));
  const initial = rt.mount(CustomAddModal, props);
  assert.equal(options(initial)[1].props.accessibilityState.selected, true);
  options(initial)[0].props.onPress();
  assert.equal(options(rt.render())[0].props.accessibilityState.selected, true);

  rt.render({ ...props, visible: false });
  assert.equal(options(rt.render(props))[1].props.accessibilityState.selected, true);

  models = [models[0]];
  const refreshed = rt.render();
  assert.equal(options(refreshed)[0].props.accessibilityState.selected, true);
  await nodes(refreshed)
    .filter((node) => node.type === 'Button')
    .at(-1)
    .props.onPress();
  assert.deepEqual(submissions, [1]);
  rt.unmount();
});
