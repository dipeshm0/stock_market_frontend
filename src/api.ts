import { useQuery, QueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import type { Branding, User } from './contracts/contracts'
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 10000, refetchOnWindowFocus: false } },
})
export type Login = { user: User; csrf: string }
export const useApp = create<{ login?: Login; message: string; room: string }>(() => ({
  message: '',
  room: '',
}))
let timeout: number
export function notify(message: string) {
  clearTimeout(timeout)
  useApp.setState({ message })
  timeout = window.setTimeout(() => useApp.setState({ message: '' }), 5000)
}
export async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch((import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '') + path, {
    credentials: 'include',
    method,
    headers: {
      'Content-Type': body instanceof Blob ? 'application/octet-stream' : 'application/json',
      'X-CSRF-Token': useApp.getState().login?.csrf || '',
    },
    body: body instanceof Blob ? body : body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401 && useApp.getState().login) {
    client.clear()
    useApp.setState({ login: undefined, room: '' })
  }
  if (!response.ok) throw Error((await response.json().catch(() => ({}))).error || 'Connection failed')
  return response
}
export async function api<T = boolean>(path: string, method = 'GET', body?: unknown): Promise<T> {
  return (await request(path, method, body)).json()
}
export function useData<T>(path: string, interval?: number) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    enabled: !!path,
    refetchInterval: interval || false,
  })
}
export async function save(path: string, body?: unknown, method = 'POST', message = 'Saved') {
  try {
    await api(path, method, body)
    await client.invalidateQueries()
    if (message) notify(message)
    return true
  } catch (e) {
    notify(String(e))
    return false
  }
}
export function useBrand() {
  return useQuery({
    queryKey: ['/settings'],
    queryFn: () => api<Branding>('/settings'),
    refetchInterval: (query) => (query.state.status === 'error' ? 5000 : false),
  })
}
