// Stats and Settings: what is on screen is true, and an edit is never dropped without a word.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import Settings from '../screens/Settings'
import Stats from '../screens/Stats'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const click = async (el) => { fireEvent.click(el); await wait() }
const run = (n) => ({ id: n, job_type: `run-${n}`, status: 'completed', started_at: '2026-12-01T00:00:00Z' })

let routes
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  routes = {
    '/stats': { total_applications: 3 }, '/health/entities': {}, '/persona': {}, '/settings/defaults': {},
    '/stats/llm-costs': { by_purpose: [], total_calls: 0, total_cost_usd: 0 },
    '/settings': { role_match_weights: '{"required":3}', llm_models_list: [] },
    '/linkedin/session': { phase: 'idle', summary: 'Session ok' },
  }
  api.get.mockImplementation(async (url, cfg) => {
    const r = routes[url]
    return { data: typeof r === 'function' ? await r(cfg?.params || {}) : (r ?? []) }
  })
  api.patch.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

const open = async (Screen) => { render(<MemoryRouter><Screen /></MemoryRouter>); await wait() }

it('Stats: schedules name the day the scheduler runs on (0 = Monday)', async () => {
  routes['/scheduler/jobs'] = [['a', '0 2 * * 0'], ['b', '0 */6 * * *'], ['c', 'Every 90 min']].map(([id, schedule]) => ({ id, name: id, schedule }))
  await open(Stats)
  expect(screen.getByText('Every Monday at 02:00')).toBeTruthy()
  expect(screen.getByText('Every 6 hours')).toBeTruthy()
  expect(screen.getByText('Every 90 min')).toBeTruthy()
})

it('Stats: a slow answer for the previous period does not replace the current one', async () => {
  let slow
  routes['/stats/llm-costs'] = ({ days }) => (days === 1 ? new Promise((r) => { slow = r }) : { by_purpose: [], total_calls: days, total_cost_usd: 0 })
  await open(Stats)
  await click(screen.getByText('1d'))
  await click(screen.getByText('7d'))
  await act(async () => { slow({ by_purpose: [], total_calls: 1111, total_cost_usd: 0 }) })
  expect(screen.queryByText('1,111')).toBeNull()
  expect(screen.getAllByText('7').length).toBeGreaterThan(0)
})

it('Stats: a failed cost request does not read as no calls', async () => {
  routes['/stats/llm-costs'] = () => { throw new Error('down') }
  await open(Stats)
  expect(screen.queryByText('No LLM calls in this period.')).toBeNull()
})

it('Stats: new runs neither drop nor repeat rows once more are loaded', async () => {
  let newest = 60
  routes['/monitor/history'] = ({ limit, offset = 0 }) => Array.from({ length: limit }, (_, i) => run(newest - offset - i)).filter((r) => r.id > 0)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  render(<MemoryRouter><Stats /></MemoryRouter>)
  await act(async () => { await vi.advanceTimersByTimeAsync(50) })
  newest = 62                                                     // two runs arrive before the next page is asked for
  await act(async () => { fireEvent.click(screen.getByText('Load more')); await vi.advanceTimersByTimeAsync(50) })
  expect(screen.getAllByText('run-31')).toHaveLength(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })   // the poll re-reads page one
  for (const id of [62, 61, 33, 32, 31, 30]) expect(screen.getAllByText(`run-${id}`)).toHaveLength(1)
})

it('Settings: closing on invalid JSON warns once before the edit is dropped', async () => {
  await open(Settings)
  await click(screen.getByLabelText('Edit Scoring weights'))
  fireEvent.change(screen.getByRole('textbox', { name: 'Scoring weights' }), { target: { value: '{"required": 5' } })
  await click(screen.getByLabelText('Done editing Scoring weights'))
  expect(screen.getByRole('textbox', { name: 'Scoring weights' }).value).toBe('{"required": 5')
  expect(screen.getByText(/close again to discard/)).toBeTruthy()
  await click(screen.getByLabelText('Done editing Scoring weights'))
  expect(screen.queryByLabelText('Scoring weights')).toBeNull()
  expect(api.patch).not.toHaveBeenCalled()
})

it('Settings: a refused save shows in the editor', async () => {
  api.patch.mockRejectedValue({ response: { status: 400, data: { detail: 'Invalid' } } })
  await open(Settings)
  await click(screen.getByLabelText('Edit Scoring weights'))
  fireEvent.change(screen.getByRole('textbox', { name: 'Scoring weights' }), { target: { value: '{"required": 5}' } })
  await wait(700)
  expect(screen.getByText(/Could not save — the last saved version/)).toBeTruthy()
})

it('Settings: one provider’s models are not offered under another', async () => {
  routes['/llm/models'] = ({ provider }) => { if (provider === 'openrouter') return ['vendor/model-x']; throw new Error('down') }
  await open(Settings)
  await click(screen.getByLabelText('Model catalog — manage'))
  await click(screen.getByLabelText('Catalog provider'))
  await click(screen.getByText('OpenAI — sends data to OpenAI', { selector: '[role=option], [role=option] *' }))
  fireEvent.change(screen.getByLabelText('Search the model catalog'), { target: { value: 'model-x' } })
  await wait()
  expect(screen.queryByRole('option', { name: /model-x/ })).toBeNull()
})

it('Settings: a LinkedIn sign-in already running when the page opens is followed to its end', async () => {
  routes['/linkedin/session'] = { phase: 'running', detail: 'Signing in' }
  await open(Settings)
  expect(screen.getByText('Signing in')).toBeTruthy()
  routes['/linkedin/session'] = { phase: 'idle', summary: 'Session ok' }
  await wait(2700)
  expect(screen.getByText('Session ok')).toBeTruthy()
})
