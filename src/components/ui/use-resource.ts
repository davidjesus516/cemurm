import { useEffectEvent, useLayoutEffect, useMemo, useReducer, useState, type DependencyList } from "react"

type Result<T> = { data: T; error: null } | { data: undefined; error: Error }
/** Pass every fetch input in deps (same order and length on each render). */
export function useResource<T>(fetcher: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const fetchResource = useEffectEvent(fetcher)
  // This memo is a scope identity, not a cache; even a switch back starts empty.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- callers supply the dependency list
  const scope = useMemo(() => ({}), deps)
  const [version, reload] = useReducer((value: number) => value + 1, 0)
  const [settled, setSettled] = useState<{ scope: object; version: number; result: Result<T> }>()

  useLayoutEffect(() => {
    const controller = new AbortController()
    async function run() {
      let result: Result<T>
      try {
        result = { data: await fetchResource(controller.signal), error: null }
      } catch (cause) {
        result = { data: undefined, error: cause instanceof Error ? cause : new Error(String(cause), { cause }) }
      }
      if (!controller.signal.aborted) setSettled({ scope, version, result })
    }
    void run()
    return () => controller.abort()
  }, [scope, version])

  const result = settled?.scope === scope && settled.version === version ? settled.result : undefined
  return { data: result?.data, loading: !result, error: result?.error ?? null, reload }
}
