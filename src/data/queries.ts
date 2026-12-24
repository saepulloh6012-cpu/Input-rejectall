import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Master, Temuan } from '../domain/types'
import { repo } from './repo'

// networkMode 'always': sumber data lokal, harus tetap jalan saat offline
export const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Infinity, gcTime: Infinity, networkMode: 'always', retry: false },
    mutations: { networkMode: 'always' },
  },
})

export const useMaster = () => useQuery({ queryKey: ['master'], queryFn: repo.master })
export const useTemuan = () => useQuery({ queryKey: ['temuan'], queryFn: repo.temuan })
export const useUserName = () => useQuery({ queryKey: ['user'], queryFn: repo.user })

export function useSaveMaster() {
  const q = useQueryClient()
  return useMutation({ mutationFn: (m: Master) => repo.saveMaster(m), onMutate: m => q.setQueryData(['master'], m) })
}
export function useSaveTemuan() {
  const q = useQueryClient()
  return useMutation({
    mutationFn: (r: Temuan) => repo.saveTemuan(r),
    onMutate: r => q.setQueryData<Temuan[]>(['temuan'], (a = []) => (a.some(x => x.id === r.id) ? a.map(x => (x.id === r.id ? r : x)) : [...a, r])),
  })
}
