import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import i18n from '@/config/i18n'
import { api } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from './caseTransform'

interface ResourceHooksOptions {
  /** Picks the `common:resources.<entityKey>.*` toast messages (whole sentences: gender differs per language). */
  entityKey: 'branch' | 'serviceOrder'
  /**
   * When set, useCreate/useUpdate wrap the request body under this key
   * (Rails strong-params convention, e.g. `{ branch: { name } }`), and every
   * request/response passes through a snake_case <-> camelCase transform.
   * Domains that omit this keep today's unwrapped, untransformed behavior —
   * required for the still-mocked resources this factory also serves.
   */
  paramKey?: string
  /**
   * Overrides the flat `/${resource}` path for useList/useCreate only —
   * get/update/delete always stay flat at `/${resource}/{id}`, matching this
   * backend's shallow-nesting convention. `{name}` placeholders are filled
   * from the object passed to useList/useCreate and removed from the query
   * string / request body before sending.
   */
  collectionPath?: string
}

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return ''
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
  if (entries.length === 0) return ''
  return `?${new URLSearchParams(entries).toString()}`
}

/**
 * Fills `{name}` placeholders in `template` from `source`, returning the
 * built path plus a shallow copy of `source` with the consumed keys removed
 * — the caller sends what's left as the query string (useList) or request
 * body (useCreate).
 */
function fillPathTemplate(
  template: string,
  source: Record<string, unknown>,
): { path: string; rest: Record<string, unknown> } {
  const rest = { ...source }
  const path = template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = rest[key]
    delete rest[key]
    return typeof value === 'string' ? value : ''
  })
  return { path, rest }
}

export function createResourceHooks<
  T extends { id: string },
  TCreateInput = Partial<T>,
  TUpdateInput = Partial<TCreateInput>,
>(resource: string, options: ResourceHooksOptions) {
  const keys = {
    all: [resource] as const,
    list: (params?: Record<string, string | undefined>) => [resource, 'list', params] as const,
    detail: (id: string) => [resource, 'detail', id] as const,
  }

  function useList(
    params?: Record<string, string | undefined>,
    queryOptions?: { enabled?: boolean },
  ) {
    return useQuery({
      queryKey: keys.list(params),
      queryFn: async () => {
        const { path, rest } = options.collectionPath
          ? fillPathTemplate(options.collectionPath, params ?? {})
          : { path: `/${resource}`, rest: (params ?? {}) as Record<string, unknown> }
        const data = await api<unknown>(`${path}${buildQueryString(rest)}`)
        return (options.paramKey ? keysToCamelCase<T[]>(data) : data) as T[]
      },
      enabled: queryOptions?.enabled,
    })
  }

  function useGet(id: string) {
    return useQuery({
      queryKey: keys.detail(id),
      queryFn: async () => {
        const data = await api<unknown>(`/${resource}/${id}`)
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      enabled: Boolean(id),
    })
  }

  function useCreate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: async (input: TCreateInput) => {
        const { path, rest } = options.collectionPath
          ? fillPathTemplate(options.collectionPath, input as Record<string, unknown>)
          : { path: `/${resource}`, rest: input as Record<string, unknown> }
        const body = options.paramKey ? { [options.paramKey]: keysToSnakeCase(rest) } : rest
        const data = await api<unknown>(path, { method: 'POST', body: JSON.stringify(body) })
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(i18n.t(`resources.${options.entityKey}.created`))
      },
      onError: () => {
        toast.error(i18n.t(`resources.${options.entityKey}.createFailed`))
      },
    })
  }

  function useUpdate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: async ({ id, input }: { id: string; input: TUpdateInput }) => {
        const body = options.paramKey ? { [options.paramKey]: keysToSnakeCase(input) } : input
        const data = await api<unknown>(`/${resource}/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(i18n.t(`resources.${options.entityKey}.updated`))
      },
      onError: () => {
        toast.error(i18n.t(`resources.${options.entityKey}.updateFailed`))
      },
    })
  }

  function useDelete() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (id: string) => api<void>(`/${resource}/${id}`, { method: 'DELETE' }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(i18n.t(`resources.${options.entityKey}.deleted`))
      },
      onError: () => {
        toast.error(i18n.t(`resources.${options.entityKey}.deleteFailed`))
      },
    })
  }

  return { keys, useList, useGet, useCreate, useUpdate, useDelete }
}
