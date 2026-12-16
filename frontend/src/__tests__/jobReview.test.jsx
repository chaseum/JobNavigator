// The résumé review keeps what the user is typing, and shows a new draft when one is made.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import JobDetail from '../screens/JobDetail'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() } }))

const version = (id, text) => ({
  id, kind: 'tailored', status: 'draft', created_at: '2026-12-01T00:00:00Z', counts: {}, audit: { claims: [] }, base: null,
  resume: { sections: [{ id: 's', title: 'Experience', entries: [{ fact_id: 'f', heading: 'Acme', bullets: [{ id: 'b', text, source_fact_ids: [] }] }] }] },
})
let versions, running
const workspace = () => ({
  job: { id: 'j', title: 'Engineer', company: 'Acme', url: 'https://x.test' }, analysis: { id: 1 }, requirements: [], headlines: {},
  match: { score: 70 }, running, resume_audit: { base: null, tailored: null },
})

beforeEach(() => {
  vi.useFakeTimers()
  versions = [version('v1', 'First draft')]
  running = []
  api.get.mockImplementation(async (url) => {
    if (url === '/copilot/jobs/j') return { data: workspace() }
    if (url === '/resume-versions') return { data: versions }
    if (url.startsWith('/resume-versions/')) return { data: versions.find((v) => url.endsWith(v.id)) }
    if (url.startsWith('/monitor/run/')) return { data: { status: 'completed' } }
    return { data: url === '/profile' ? { facts: [] } : {} }
  })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const open = async () => {
  render(<MemoryRouter initialEntries={['/jobs/j?tab=resume']}><Routes><Route path="/jobs/:id" element={<JobDetail />} /></Routes></MemoryRouter>)
  await tick(); await tick()
}
const typeEdit = () => {
  fireEvent.click(screen.getByText('Edit'))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'My own words' } })
}

describe('résumé review', () => {
  it('keeps an open edit while a run is polled', async () => {
    running = ['copilot_match']
    await open()
    typeEdit()
    await tick(2600); await tick()
    expect(screen.getByRole('textbox').value).toBe('My own words')
  })
  it('keeps the typed text when saving fails', async () => {
    api.post.mockRejectedValue(new Error('offline'))
    await open()
    typeEdit()
    fireEvent.click(screen.getByText('Save'))
    await tick()
    expect(screen.getByRole('textbox').value).toBe('My own words')
  })
  it('shows the new draft when tailoring finishes', async () => {
    api.post.mockResolvedValue({ data: { run_id: 7 } })
    await open()
    fireEvent.click(screen.getAllByText('Regenerate')[0])
    await tick()
    versions = [version('v2', 'Second draft'), ...versions]
    await tick(2600); await tick()
    expect(screen.getByText('Second draft')).toBeTruthy()
  })
})
