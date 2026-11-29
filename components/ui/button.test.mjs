import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('./button.tsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const module = { exports: {} };
const imports = {
  'react-native': { Pressable: 'Pressable' },
  '@/utils/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
};
new vm.Script(`(function(require, module, exports) { ${outputText}\n})`).runInThisContext()(
  (name) => imports[name] ?? require(name),
  module,
  module.exports
);
const { Button } = module.exports;

test('renders supplied children directly without wrapping or replacing them', () => {
  const children = [{ type: 'Icon' }, { type: 'Text', children: 'Photos' }];
  const button = Button({ children });
  assert.equal(button.type, 'Pressable');
  assert.equal(button.props.children, children);
  assert.equal(button.props.accessibilityRole, 'button');
  assert.match(button.props.className, /bg-primary/);
  assert.match(button.props.className, /h-11/);
});

test('supports native pressable render children and forwards event handlers unchanged', () => {
  const children = ({ pressed }) => (pressed ? 'Pressed' : 'Idle');
  const onPress = async () => {};
  const button = Button({ children, onPress, testID: 'photos' });
  assert.equal(button.props.children, children);
  assert.equal(button.props.onPress, onPress);
  assert.equal(button.props.testID, 'photos');
});

test('preserves accessibility state while reflecting the disabled state', () => {
  const button = Button({
    disabled: true,
    accessibilityState: { busy: true },
    accessibilityLabel: 'Import',
  });
  assert.deepEqual(button.props.accessibilityState, { busy: true, disabled: true });
  assert.equal(button.props.disabled, true);
  assert.equal(button.props.accessibilityLabel, 'Import');
  assert.match(button.props.className, /opacity-50/);
});

test('supports variant, size, and layout overrides', () => {
  const button = Button({ variant: 'secondary', size: 'sm', className: 'flex-1 rounded-full' });
  assert.match(button.props.className, /bg-secondary/);
  assert.match(button.props.className, /h-9/);
  assert.match(button.props.className, /flex-1 rounded-full/);
});
