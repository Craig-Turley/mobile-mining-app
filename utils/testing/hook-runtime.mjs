import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import vm from 'node:vm';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);

// Deterministic hook adapter for testing committed renders without native hosts.
export function hookRuntime() {
  const slots = [];
  let cursor = 0;
  let dirty = false;
  let pending = [];
  let component;
  let props;
  let result;
  const same = (a, b) => a && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

  function effect(callback, deps, layout) {
    const index = cursor++;
    const previous = slots[index];
    if (same(previous?.deps, deps)) return;
    pending.push({ index, callback, deps, layout });
  }

  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in slots))
        slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [
        slots[index].value,
        (update) => {
          const next = typeof update === 'function' ? update(slots[index].value) : update;
          if (!Object.is(next, slots[index].value)) {
            slots[index].value = next;
            dirty = true;
          }
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useMemo(factory, deps) {
      const index = cursor++;
      if (!same(slots[index]?.deps, deps)) slots[index] = { deps, value: factory() };
      return slots[index].value;
    },
    useCallback(callback, deps) {
      return hooks.useMemo(() => callback, deps);
    },
    useEffect: (callback, deps) => effect(callback, deps, false),
    useLayoutEffect: (callback, deps) => effect(callback, deps, true),
  };

  function flush() {
    for (let i = 0; dirty && i < 50; i++) {
      dirty = false;
      cursor = 0;
      pending = [];
      result = component(props);
      // React discards effects from renders that adjust their own state.
      if (dirty) continue;
      for (const entry of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        slots[entry.index]?.cleanup?.();
        slots[entry.index] = { deps: entry.deps, cleanup: entry.callback() };
      }
    }
    if (dirty) throw new Error('Hook did not settle');
    return result;
  }

  return {
    load(url, imports = {}) {
      const output = ts.transpileModule(readFileSync(url, 'utf8'), {
        fileName: url.pathname,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText;
      const module = { exports: {} };
      new vm.Script(`(function(require, module, exports) { ${output}\n})`).runInThisContext()(
        (name) => (name === 'react' ? hooks : (imports[name] ?? require(name))),
        module,
        module.exports
      );
      return module.exports;
    },
    mount(fn, initialProps) {
      component = fn;
      props = initialProps;
      dirty = true;
      return flush();
    },
    render(nextProps = props) {
      props = nextProps;
      dirty = true;
      return flush();
    },
    async settle() {
      await tick();
      return flush();
    },
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
    },
  };
}

export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
