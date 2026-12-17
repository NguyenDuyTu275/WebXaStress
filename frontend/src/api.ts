import type { DestructionMethod, RecordResult, StatsSummary, University } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    let message = `Lỗi máy chủ (${res.status})`
    try {
      const body = (await res.json()) as { message?: string | string[] }
      if (body.message) message = Array.isArray(body.message) ? body.message.join(', ') : body.message
    } catch {
      /* không phải JSON */
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export const api = {
  universities: () => request<University[]>('/universities'),
  university: (id: string) => request<University>(`/universities/${encodeURIComponent(id)}`),
  methods: () => request<DestructionMethod[]>('/methods'),
  stats: () => request<StatsSummary>('/stats'),
  recordDestruction: (body: { universityId: string; methodId: string; damage: number; razed: boolean }) =>
    request<RecordResult>('/destructions', { method: 'POST', body: JSON.stringify(body) }),
}
