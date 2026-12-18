// Job Detail: what a finished run or a retry brought in is shown without reopening the page.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import JobDetail from '../screens/JobDetail'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), defaults: {} } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
const tick = (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const click = async (el) => { fireEvent.click(el); await tick() }

let analyzed, down
beforeEach(() => {
  vi.clearAllMocks(); analyzed = false; down = false
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  api.get.mockImplementation(async (url) => {
    if (down) throw new Error('down')
    if (url === '/copilot/jobs/7') return { data: { job: { id: 7, title: 'Luthier', company: 'Acme', url: 'https://example.com', needs_job_details: !analyzed }, running: [], requirements: [], needs_job_details: !analyzed, analysis: analyzed ? { id: 1 } : null } }
    if (url === '/jobs/7') return { data: { id: 7, status: 'new', description: analyzed ? 'Build violins.' : '' } }
    if (url.startsWith('/monitor/run/')) { analyzed = true; return { data: { status: 'completed' } } }
    if (url === '/profile') return { data: { facts: [] } }
    return { data: [] }
  })
  api.post.mockResolvedValue({ data: { run_id: 'r1' } })
  api.patch.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.useRealTimers() })
const open = async () => {
  render(<MemoryRouter initialEntries={['/jobs/7']}><Routes><Route path="/jobs/:id" element={<JobDetail />} /></Routes></MemoryRouter>)
  await tick()
}

it('the description fetched by "Get job details" appears when the run ends', async () => {
  await open()
  await click(screen.getByText('Get job details'))
  await tick(2600)
  expect(screen.getByText('Build violins.')).toBeTruthy()
})

it('Retry loads the whole job, not only the workspace', async () => {
  down = true
  await open()
  down = false; analyzed = true
  await click(screen.getByText('Retry'))
  expect(screen.getByText('Build violins.')).toBeTruthy()
})

it('saving here updates the sidebar counts', async () => {
  const seen = vi.fn()
  window.addEventListener('jn:counts-changed', seen)
  await open()
  await click(screen.getByTitle('Save'))
  window.removeEventListener('jn:counts-changed', seen)
  expect(api.patch).toHaveBeenCalled()
  expect(seen).toHaveBeenCalledTimes(1)
})
