import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import NotesSlide from './NotesSlide'

describe('NotesSlide', () => {
  it('captures a typed note and hides the mic when dictation is unsupported', async () => {
    const calls = mockApi({ '/api/notes': [], 'POST /api/notes': { id: 1, text: 'Buy milk', category: '', task_id: null, created_at: new Date().toISOString() } })
    renderWith(<NotesSlide {...slideProps} />)
    expect(await screen.findByText('No notes yet.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Dictate')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('New note'), { target: { value: 'Buy milk' } })
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(calls.find((c) => c.init?.method === 'POST')?.init?.body).toBe('{"text":"Buy milk","category":""}'))
  })

  it('converts a note into a task', async () => {
    const calls = mockApi({
      '/api/notes': [{ id: 7, text: 'Call bank', category: '', task_id: null, created_at: new Date().toISOString() }],
      'POST /api/notes/7/to-task': {},
    })
    renderWith(<NotesSlide {...slideProps} />)
    fireEvent.click(await screen.findByText('→ task'))
    await waitFor(() => expect(calls.some((c) => c.path === '/api/notes/7/to-task')).toBe(true))
  })
})
