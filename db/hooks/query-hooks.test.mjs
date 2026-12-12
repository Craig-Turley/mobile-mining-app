import assert from 'node:assert/strict';
import test from 'node:test';
import { deferred, hookRuntime } from '../../utils/testing/hook-runtime.mjs';

test('query uses the latest committed callbacks without refetching on callback identity changes', async () => {
  const rt = hookRuntime();
  const { useQuery } = rt.load(new URL('./use-query.ts', import.meta.url));
  const first = deferred();
  let calls = 0;
  const query = () => {
    calls++;
    return first.promise;
  };
  rt.mount(({ query, map, id }) => useQuery(query, map, [id]), {
    query,
    map: (v) => v,
    id: 1,
  });
  const nextQuery = async () => {
    calls++;
    return 5;
  };
  rt.render({ query: nextQuery, map: (v) => v * 2, id: 1 });
  assert.equal(calls, 1);
  first.resolve(3);
  assert.equal((await rt.settle()).data, 6);
  rt.render({ query: nextQuery, map: (v) => v * 2, id: 2 });
  assert.equal((await rt.settle()).data, 10);
  assert.equal(calls, 2);
  rt.unmount();
});

test('query ignores stale results after dependencies change', async () => {
  const rt = hookRuntime();
  const { useQuery } = rt.load(new URL('./use-query.ts', import.meta.url));
  const old = deferred();
  rt.mount(
    ({ id }) =>
      useQuery(
        () => (id === 1 ? old.promise : Promise.resolve(2)),
        (v) => v,
        [id]
      ),
    {
      id: 1,
    }
  );
  assert.equal(rt.render({ id: 2 }).isLoading, true);
  assert.equal((await rt.settle()).data, 2);
  old.resolve(1);
  assert.equal((await rt.settle()).data, 2);
  rt.unmount();
});

test('mutation keeps its public callback stable while using committed query and mapper updates', async () => {
  const rt = hookRuntime();
  const { useMutation } = rt.load(new URL('./use-mutation.ts', import.meta.url));
  const first = rt.mount(({ run, map }) => useMutation(run, map), {
    run: async (v) => v,
    map: (v) => v,
  });
  const next = rt.render({ run: async (v) => v + 1, map: (v) => v * 3 });
  assert.equal(next.mutate, first.mutate);
  assert.equal(await first.mutate(2), 9);
  const result = await rt.settle();
  assert.equal(result.data, 9);
  assert.equal(result.isSuccess, true);
  assert.equal(result.isPending, false);
  rt.unmount();
});
