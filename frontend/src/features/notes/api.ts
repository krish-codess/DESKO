import { useResource } from '@/hooks/useResource'
import { del, get, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Note } from './types'

export const useNotes = () => useResource('notes', () => get<Note[]>('/api/notes?limit=30'))

export async function addNote(text: string, category = '') {
  const n = await post<Note>('/api/notes', { text, category })
  invalidate('notes')
  return n
}

export async function noteToTask(id: number) {
  await post(`/api/notes/${id}/to-task`, { priority: 2 })
  invalidate('notes', 'tasks')
}

export async function deleteNote(id: number) {
  await del(`/api/notes/${id}`)
  invalidate('notes')
}
