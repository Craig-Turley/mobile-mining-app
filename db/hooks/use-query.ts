import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type UseQueryResult<TData> = {
  data: TData | null;
  isLoading: boolean;
  error: unknown;
  isError: boolean;
};

type UseQueryOptions = {
  enabled?: boolean;
};

export const NOPQueryMapper = <T>(value: T): T => value;

/**
 * Runs a database query and maps its raw result
 * into an application/domain type.
 */
export function useQuery<TDbData, TData>(
  queryFn: () => PromiseLike<TDbData>,
  mapResult: (data: TDbData) => TData,
  deps: React.DependencyList,
  options: UseQueryOptions = {}
): UseQueryResult<TData> {
  const { enabled = true } = options;

  const queryFnRef = useRef(queryFn);
  const mapResultRef = useRef(mapResult);

  useLayoutEffect(() => {
    queryFnRef.current = queryFn;
    mapResultRef.current = mapResult;
  }, [queryFn, mapResult]);

  // Callers pass inline arrays. Keep a value-compared snapshot so the effect has
  // a fixed dependency list without refetching merely because the array is new.
  const [queryDeps, setQueryDeps] = useState<React.DependencyList>(() => [...deps]);
  if (
    queryDeps.length !== deps.length ||
    queryDeps.some((dep, index) => !Object.is(dep, deps[index]))
  ) {
    setQueryDeps([...deps]);
  }

  const [result, setResult] = useState<{
    deps: React.DependencyList;
    data: TData | null;
    error: unknown;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!enabled) {
      return;
    }

    async function run() {
      try {
        const dbData = await queryFnRef.current();
        const mappedData = mapResultRef.current(dbData);

        if (!cancelled) {
          setResult({
            deps: [...queryDeps],
            data: mappedData,
            error: null,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setResult({
            deps: [...queryDeps],
            data: null,
            error,
          });
        }
      }
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, [enabled, queryDeps]);

  const isCurrentResult =
    result !== null &&
    result.deps.length === deps.length &&
    result.deps.every((dep, index) => Object.is(dep, deps[index]));

  return {
    data: isCurrentResult ? result.data : null,
    isLoading: enabled && !isCurrentResult,
    error: isCurrentResult ? result.error : null,
    isError: isCurrentResult && result.error !== null,
  };
}
