import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'

interface ResourceHooksOptions {
  entityLabel: string
}

function buildQueryString(params?: Record<string, string | undefined>): string {
  if (!params) return ''
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  )
  if (entries.length === 0) return ''
  return `?${new URLSearchParams(entries).toString()}`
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

  function useList(params?: Record<string, string | undefined>, options?: { enabled?: boolean }) {
    return useQuery({
      queryKey: keys.list(params),
      queryFn: () => api<T[]>(`/${resource}${buildQueryString(params)}`),
      enabled: options?.enabled,
    })
  }

  function useGet(id: string) {
    return useQuery({
      queryKey: keys.detail(id),
      queryFn: () => api<T>(`/${resource}/${id}`),
      enabled: Boolean(id),
    })
  }

  function useCreate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (input: TCreateInput) =>
        api<T>(`/${resource}`, { method: 'POST', body: JSON.stringify(input) }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Cadastro de ${options.entityLabel.toLowerCase()} realizado com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível cadastrar ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  function useUpdate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: ({ id, input }: { id: string; input: TUpdateInput }) =>
        api<T>(`/${resource}/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Atualização de ${options.entityLabel.toLowerCase()} realizada com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível atualizar ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  function useDelete() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (id: string) => api<void>(`/${resource}/${id}`, { method: 'DELETE' }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Remoção de ${options.entityLabel.toLowerCase()} realizada com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível remover ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  return { keys, useList, useGet, useCreate, useUpdate, useDelete }
}
