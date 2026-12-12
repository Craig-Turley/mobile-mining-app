import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('./anchored-menu.tsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

function mount({
  anchor = [300, 100, 24, 24],
  window = { width: 390, height: 844 },
  ...rootProps
} = {}) {
  const slots = new Map();
  const frames = [];
  const contexts = [];
  let activeSlots;
  let cursor;
  let effects;
  let measure;
  let haptics = 0;
  const hooks = {
    ...React,
    createContext(value) {
      const context = { Provider: 'Provider', value };
      contexts.push(context);
      return context;
    },
    useContext: (context) => context.value,
    useRef(value) {
      const index = cursor++;
      if (!(index in activeSlots)) activeSlots[index] = { current: value };
      return activeSlots[index];
    },
    useState(initial) {
      const index = cursor++;
      const state = activeSlots;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [
        state[index],
        (update) => {
          state[index] = typeof update === 'function' ? update(state[index]) : update;
        },
      ];
    },
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useEffect(effect, deps) {
      const index = cursor++;
      const state = activeSlots;
      const previous = state[index];
      if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
      effects.push(() => {
        previous?.cleanup?.();
        state[index] = { deps, cleanup: effect() };
      });
    },
  };
  const imports = {
    react: hooks,
    'react-native': {
      Modal: 'Modal',
      Pressable: 'Pressable',
      ScrollView: 'ScrollView',
      View: 'View',
      StyleSheet: { create: (styles) => styles, absoluteFill: { position: 'absolute' } },
      useWindowDimensions: () => window,
    },
    'expo-haptics': {
      ImpactFeedbackStyle: { Light: 'light' },
      impactAsync: async () => {
        haptics++;
      },
    },
    '@/utils/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
  };
  const module = { exports: {} };
  new vm.Script(
    `(function(require, module, exports, requestAnimationFrame, __DEV__) { ${outputText}\n})`
  ).runInThisContext()(
    (name) => imports[name] ?? require(name),
    module,
    module.exports,
    (fn) => frames.push(fn),
    false
  );

  function render(name, props = {}) {
    if (!slots.has(name)) slots.set(name, []);
    activeSlots = slots.get(name);
    cursor = 0;
    effects = [];
    const tree = module.exports[name](props);
    if (name === 'AnchoredMenu') contexts[0].value = tree.props.value;
    for (const effect of effects) effect();
    return tree;
  }
  function root(updates = {}) {
    Object.assign(rootProps, updates);
    render('AnchoredMenu', { children: 'children', ...rootProps });
  }
  function find(node, predicate) {
    if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
    if (!React.isValidElement(node)) return null;
    return predicate(node) ? node : find(node.props.children, predicate);
  }
  function event() {
    return { isDefaultPrevented: () => false, persist() {} };
  }
  root();
  const trigger = render('AnchoredMenuTrigger', { children: 'trigger' });
  trigger.props.ref({
    measureInWindow(callback) {
      measure = () => callback(...anchor);
    },
  });

  return {
    render,
    root,
    find,
    event,
    window,
    context: () => contexts[0].value,
    haptics: () => haptics,
    finishMeasurement: () => measure?.(),
    open() {
      const trigger = render('AnchoredMenuTrigger', { children: 'trigger' });
      find(trigger, (node) => node.type === 'Pressable').props.onPress(event());
      measure?.();
      root();
    },
    layout(height, children = 'items') {
      const content = render('AnchoredMenuContent', { children });
      const surface = find(content, (node) => node.props.accessibilityRole === 'menu');
      surface.props.onLayout({ nativeEvent: { layout: { height } } });
      const measured = render('AnchoredMenuContent', { children });
      return find(measured, (node) => node.props.accessibilityRole === 'menu');
    },
    flushActions() {
      while (frames.length) frames.shift()();
    },
  };
}

test('trigger opens the menu and exposes accessibility state', () => {
  const menu = mount();
  assert.equal(menu.render('AnchoredMenuContent'), null);
  menu.open();
  assert.equal(menu.context().visible, true);
  assert.equal(menu.haptics(), 1);
  const trigger = menu.render('AnchoredMenuTrigger', { accessibilityLabel: 'Video actions' });
  const pressable = menu.find(trigger, (node) => node.type === 'Pressable');
  assert.equal(pressable.props.accessibilityLabel, 'Video actions');
  assert.equal(pressable.props.accessibilityState.expanded, true);
});

test('content preserves arbitrary children and uses measured height below or above the trigger', () => {
  const children = React.createElement(React.Fragment, null, React.createElement('CustomGroup'));
  const below = mount();
  below.open();
  const surface = below.layout(133, children);
  assert.equal(surface.props.style.at(-1).top, 128);
  assert.equal(surface.props.style.at(-1).opacity, 1);
  assert.equal(surface.props.children.props.children, children);

  const above = mount({ anchor: [300, 790, 24, 24] });
  above.open();
  assert.equal(above.layout(133).props.style.at(-1).top, 653);
});

test('menu width, height, and position are constrained to the window', () => {
  const menu = mount({ menuWidth: 600, anchor: [-10, 790, 24, 24] });
  menu.open();
  const style = menu.layout(1200).props.style.at(-1);
  assert.equal(style.width, 366);
  assert.equal(style.maxHeight, 820);
  assert.equal(style.top, 12);
  assert.equal(style.right, 12);
});

test('backdrop and native back dismissal close the menu', () => {
  const menu = mount();
  menu.open();
  const content = menu.render('AnchoredMenuContent');
  menu.find(content, (node) => node.props.accessibilityLabel === 'Close menu').props.onPress();
  menu.root();
  assert.equal(menu.context().visible, false);
  menu.open();
  menu.render('AnchoredMenuContent').props.onRequestClose();
  menu.root();
  assert.equal(menu.context().visible, false);
});

test('items close the menu before running an action, and repeated taps run it once', () => {
  const menu = mount();
  menu.open();
  const actions = [];
  const children = React.createElement('Text', null, 'Delete');
  const item = menu.render('AnchoredMenuItem', {
    children,
    onPress: () => actions.push(menu.context().visible),
    className: 'custom',
  });
  assert.equal(item.props.children, children);
  assert.match(item.props.className, /custom/);
  item.props.onPress(menu.event());
  item.props.onPress(menu.event());
  assert.equal(actions.length, 0);
  menu.root();
  assert.equal(menu.context().visible, false);
  menu.flushActions();
  assert.deepEqual(actions, [false]);
});

test('disabled menus and items do not open or execute actions', () => {
  const disabledMenu = mount({ disabled: true });
  disabledMenu.open();
  assert.equal(disabledMenu.context().visible, false);
  assert.equal(disabledMenu.haptics(), 0);

  const menu = mount();
  menu.open();
  let calls = 0;
  const item = menu.render('AnchoredMenuItem', { disabled: true, onPress: () => calls++ });
  assert.equal(item.props.accessibilityState.disabled, true);
  item.props.onPress(menu.event());
  menu.flushActions();
  assert.equal(calls, 0);
  assert.equal(menu.context().visible, true);
});

test('a caller can prevent opening from the trigger press handler', () => {
  const menu = mount();
  const trigger = menu.render('AnchoredMenuTrigger', {
    onPress: (event) => event.preventDefault(),
  });
  let prevented = false;
  menu
    .find(trigger, (node) => node.type === 'Pressable')
    .props.onPress({
      preventDefault: () => {
        prevented = true;
      },
      isDefaultPrevented: () => prevented,
    });
  assert.equal(menu.context().visible, false);
  assert.equal(typeof trigger.props.ref, 'function');
});

test('disabling an open menu hides it immediately and re-enabling does not reopen it', () => {
  const menu = mount();
  menu.open();
  assert.equal(menu.context().visible, true);

  menu.root({ disabled: true });
  assert.equal(menu.context().visible, false);
  assert.equal(menu.render('AnchoredMenuContent'), null);

  menu.root({ disabled: false });
  assert.equal(menu.context().visible, false);
  menu.open();
  assert.equal(menu.context().visible, true);
});

test('disabling a menu invalidates an outstanding measurement', () => {
  const menu = mount();
  const trigger = menu.render('AnchoredMenuTrigger');
  menu.find(trigger, (node) => node.type === 'Pressable').props.onPress(menu.event());

  menu.root({ disabled: true });
  menu.root({ disabled: false });
  menu.finishMeasurement();
  menu.root();

  assert.equal(menu.context().visible, false);
  assert.equal(menu.haptics(), 0);
  menu.open();
  assert.equal(menu.context().visible, true);
});

test('detaching the trigger prevents measuring and opening it', () => {
  const menu = mount();
  const trigger = menu.render('AnchoredMenuTrigger');
  trigger.props.ref(null);
  menu.open();
  assert.equal(menu.context().visible, false);
  assert.equal(menu.haptics(), 0);
});
