// The résumé editor must save what was typed, to the résumé it was typed in, and drop what was declined.
import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import ResumeEditor from '../screens/ResumeEditor'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))

const base = { header: { name: 'Base' }, summary: 'Base summary', experience: [{ company: 'A', bullets: ['Old'] }, { company: 'B', bullets: ['Same line'] }], skills: { 'Node.js etc.': 'Express' } }
const copy = { header: { name: 'Copy' }, summary: 'Base summary', experience: [{ company: 'A', bullets: ['Old', 'Same line'] }, { company: 'B', bullets: ['Same line'] }], skills: { 'Node.js etc.': 'Express, Kafka', Cloud: 'AWS' } }
const docs = {
  base: { id: 'base', name: 'Base', is_base: true, json_data: base, template: 't1' },
  copy: { id: 'copy', name: 'Copy', is_base: false, parent_id: 'base', json_data: copy, template: 't1' },
}
let gate
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); gate = null
  localStorage.setItem('jobnavigator_v2_resume_sections', '["Summary"]')
  URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {}
  api.patch.mockReset().mockResolvedValue({})
  api.get.mockImplementation(async (url) => {
    if (url === '/resumes/templates') return { data: [{ id: 't1', name: 'Plain' }, { id: 't2', name: 'Modern' }] }
    const doc = docs[url.split('/')[2]]
    if (doc && url === `/resumes/${doc.id}`) { if (doc.id === 'base') await gate; return { data: doc } }
    return { data: url === '/settings' ? {} : [] }
  })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const open = async (id) => {
  render(<MemoryRouter initialEntries={[`/resumes/${id}`]}><Routes><Route path="/resumes/:id" element={<ResumeEditor />} /></Routes></MemoryRouter>)
  await tick(); await tick(); await tick()
}
const summary = () => screen.queryByDisplayValue('Base summary')

it('keeps typed text when a layout is picked right after', async () => {
  await open('base')
  fireEvent.change(summary(), { target: { value: 'Typed' } })
  fireEvent.click(screen.getByText('Plain'))
  fireEvent.click(screen.getByText('Modern'))
  await tick(600)
  const sent = Object.assign({}, ...api.patch.mock.calls.map(([, body]) => body))
  expect([sent.json_data?.summary, sent.template]).toEqual(['Typed', 't2'])
})

it('does not offer one résumé for editing under another one’s id', async () => {
  await open('copy')
  let release; gate = new Promise((r) => { release = r })
  fireEvent.click(screen.getByText(/based on Base/))
  await tick()
  expect(summary()).toBeNull()
  release(); await tick()
  expect(summary()).not.toBeNull()
})

it('removes declined skills and bullets, only where they were added', async () => {
  await open('copy')
  fireEvent.click(screen.getByText('Review 3 changes'))
  screen.getAllByText('Decline ↩').forEach((b) => fireEvent.click(b))
  fireEvent.click(screen.getByText('Done reviewing'))
  await tick(600)
  const { json_data: saved } = api.patch.mock.calls.at(-1)[1]
  expect(saved.skills).toEqual(base.skills)
  expect(saved.experience.map((e) => e.bullets)).toEqual([['Old'], ['Same line']])
})
