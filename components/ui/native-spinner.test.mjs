import assert from 'node:assert/strict';
import test from 'node:test';
import { hookRuntime } from '../../utils/testing/hook-runtime.mjs';

test('spinner keeps one animation value across renders and stops its loop on unmount', () => {
  const rt = hookRuntime();
  let values = 0;
  let starts = 0;
  let stops = 0;
  const inputs = [];
  class Value {
    constructor() {
      values++;
    }
    interpolate(options) {
      return options;
    }
  }
  const { NativeSpinner } = rt.load(new URL('./native-spinner.tsx', import.meta.url), {
    'react-native': {
      Animated: {
        Value,
        View: 'AnimatedView',
        timing(value) {
          inputs.push(value);
          return {};
        },
        loop: () => ({ start: () => starts++, stop: () => stops++ }),
      },
      Easing: { linear: 'linear' },
    },
  });
  rt.mount(NativeSpinner);
  rt.render();
  assert.equal(values, 1);
  assert.equal(inputs.length, 1);
  assert.equal(starts, 1);
  rt.unmount();
  assert.equal(stops, 1);
});
