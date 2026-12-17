// Leaving the letter straight after typing must not lose the last words.
import { it, expect, vi, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import CoverLetterEditor from '../screens/CoverLetterEditor'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
afterEach(() => { cleanup(); vi.useRealTimers() })

it('saves an edit made just before leaving', async () => {
  vi.useFakeTimers()
  const letter = { id: 'c', name: 'Letter', template: 't', json_data: { body_paragraphs: ['First words'], greeting: 'Dear team,' } }
  api.get.mockImplementation(async (url) => ({ data: url === '/cover-letters/c' ? letter : url === '/persona' || url === '/settings' ? {} : [] }))
  api.patch.mockResolvedValue({})
  const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const view = render(<MemoryRouter initialEntries={['/cover-letters/c']}><Routes><Route path="/cover-letters/:id" element={<CoverLetterEditor />} /></Routes></MemoryRouter>)
  await tick(0); await tick(0)
  fireEvent.change(screen.getByDisplayValue('Dear team,'), { target: { value: 'Dear Ada,' } })
  view.unmount()
  await tick(600)
  expect(api.patch).toHaveBeenCalledWith('/cover-letters/c', { json_data: expect.objectContaining({ greeting: 'Dear Ada,' }) })
})
