// The Applications screen: notes survive leaving, a closed prep stays closed, Log offers each stage once.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import Applications from '../screens/Applications'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const row = { id: 'a1', job_id: 'j1', status: 'applied', title: 'Engineer', company: 'Acme', notes: '', interviews: [], status_transitions: [], updated_at: new Date().toISOString() }
let prep

beforeEach(() => {
  vi.useFakeTimers()
  api.get.mockImplementation((url) => (url.endsWith('/prep') ? new Promise((r) => { prep = r })
    : Promise.resolve({ data: url === '/applications' ? { total: 1, applications: [row] } : [] })))
  api.patch.mockReset().mockResolvedValue({ data: row })
})
afterEach(() => { cleanup(); vi.useRealTimers() })
const open = async () => { const v = render(<MemoryRouter><Applications /></MemoryRouter>); await tick(0); await tick(0); return v }

it('saves a note typed just before leaving', async () => {
  const view = await open()
  fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Call Ada' } })
  view.unmount()
  await tick(1000)
  expect(api.patch).toHaveBeenCalledTimes(1)
  expect(api.patch).toHaveBeenCalledWith('/applications/a1', { notes: 'Call Ada' })
})

it('a prep handover closed while loading does not reopen', async () => {
  await open()
  fireEvent.click(screen.getByText('Generate prep handover for AI'))
  fireEvent.click(screen.getByText('Close'))
  await act(async () => { prep({ data: { text: 'the bundle' } }) })
  expect(screen.queryByText('the bundle')).toBeNull()
})

it('Log application offers Saved once and no stage from before applying', async () => {
  await open()
  fireEvent.click(screen.getByText('+ Log application'))
  await tick(0)
  const group = screen.getByLabelText('Status')
  const labels = [...group.children].map((c) => c.textContent)
  expect(labels.filter((l) => l === 'Saved')).toHaveLength(1)
  expect(labels).toContain('Applied')
  expect(labels).not.toContain('Ready to apply')
})

it('Open cover letter opens the letter, not the form for a new one', async () => {
  api.get.mockImplementation(async (url) => ({ data: url === '/applications' ? { total: 1, applications: [{ ...row, has_cover_letter: true }] }
    : url === '/cover-letters' ? [{ id: 'c9' }, { id: 'c1' }] : [] }))
  render(<MemoryRouter initialEntries={['/applications']}><Routes>
    <Route path="/applications" element={<Applications />} /><Route path="/cover-letters/c9" element={<p>newest letter</p>} />
  </Routes></MemoryRouter>)
  await tick(0); await tick(0)
  fireEvent.click(screen.getByTitle('More actions'))
  await act(async () => { fireEvent.click(screen.getByText('Open cover letter')) })
  expect(api.get).toHaveBeenCalledWith('/cover-letters', { params: { job_id: 'j1' } })
  expect(screen.getByText('newest letter')).toBeTruthy()
})
