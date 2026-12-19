// Jobs: the list on screen always belongs to the tab and filters on screen.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import { EMPTY_PREFS } from '../jobPrefs'
import Jobs from '../screens/Jobs'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), defaults: {} } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
const tick = (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const click = async (el) => { fireEvent.click(el); await tick() }
const tab = (name) => screen.getByRole('tab', { name: new RegExp(`^${name}`) })
const job = (id, extra) => ({ id, title: `job-${id}`, company: 'Acme', status: 'new', ...extra })
// one job per tab, named after it
const perTab = ({ status, origin }) => ({ jobs: [job(origin || status)], total: 1 })

let jobs, runs, totals
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  jobs = perTab; runs = {}; totals = () => 1
  api.get.mockImplementation(async (url, cfg) => {
    if (url === '/jobs' && cfg.params.limit === 0) return { data: { total: totals(cfg.params), jobs: [] } }
    if (url === '/jobs') return { data: await jobs(cfg.params) }
    if (url === '/job-preferences') return { data: { preferences: EMPTY_PREFS, taxonomy: { job_functions: [], levels: [], job_types: [], work_models: [] } } }
    if (url === '/jobs/facets') return { data: { statuses: [{ name: 'new', count: 9 }, { name: 'saved', count: 9 }] } }
    if (url.startsWith('/monitor/run/')) return { data: await runs[url.split('/').pop()] }
    return { data: {} }
  })
  api.patch.mockResolvedValue({ data: {} })
  api.post.mockImplementation(async (url) => ({ data: { run_id: url.split('/')[3] } }))
})
afterEach(() => { cleanup(); vi.useRealTimers() })
const open = async () => { render(<MemoryRouter><Jobs /></MemoryRouter>); await tick() }

it('a slow answer for the previous tab does not replace the current one', async () => {
  let slow
  jobs = (p) => (p.status === 'saved' ? new Promise((r) => { slow = () => r(perTab(p)) }) : perTab(p))
  await open()
  await click(tab('Saved'))
  await click(tab('Applied'))
  await act(async () => { slow() })
  expect(screen.getByText('job-applied')).toBeTruthy()
  expect(screen.queryByText('job-saved')).toBeNull()
})

it('Undo after switching tabs does not load the old tab into the new one', async () => {
  await open()
  await click(screen.getByTitle('Hide this job'))
  await click(tab('Applied'))
  await click(screen.getByText('Undo'))
  expect(api.patch).toHaveBeenLastCalledWith('/jobs/new,saved', { status: 'new' }, expect.anything())
  expect(screen.getByText('job-applied')).toBeTruthy()
})

it('the reload after Refresh jobs belongs to the tab that is open by then', async () => {
  await open()
  await click(screen.getByText('Refresh jobs'))
  await click(tab('Applied'))
  await tick(8000)
  expect(screen.getByText('job-applied')).toBeTruthy()
})

it('a failed background refresh or Show more keeps the jobs on screen', async () => {
  let down = false
  jobs = () => { if (down) throw new Error('down'); return { jobs: [job('a')], total: 5 } }
  await open()
  down = true
  await tick(90000)
  expect(screen.getByText('job-a')).toBeTruthy()
  await click(screen.getByText(/^Show/))
  expect(screen.getByText('job-a')).toBeTruthy()
  expect(screen.getByText('Could not load more jobs')).toBeTruthy()
})

it('an analysis started while another is being checked still settles', async () => {
  let finishA
  runs = { a: new Promise((r) => { finishA = () => r({ status: 'completed' }) }), b: { status: 'failed', error: 'no posting text' } }
  jobs = () => ({ jobs: [job('a'), job('b')], total: 2 })
  await open()
  await click(screen.getAllByText('Analyze now')[0])
  await tick(3000)                                          // the check on a is out
  await click(screen.getByText('Analyze now'))              // b starts meanwhile
  await act(async () => { finishA() })
  await tick(3100)
  expect(screen.getByText(/no posting text/)).toBeTruthy()
})

it('removing a job from Saved lowers the count', async () => {
  jobs = () => ({ jobs: [job('a', { status: 'saved' }), job('b', { status: 'saved' })], total: 2 })
  await open()
  await click(tab('Saved'))
  await click(screen.getAllByTitle('Saved — click to unsave')[0])
  expect(screen.getByText('1 job')).toBeTruthy()
  expect(screen.queryByText(/^Show/)).toBeNull()
})

it('every tab badge counts that tab\'s own list, whichever tab is open', async () => {
  totals = ({ status, origin, recommended }) => (recommended ? 12 : origin ? 3 : status === 'saved' ? 5 : 7)
  const badges = () => screen.getAllByRole('tab').map((t) => t.textContent)
  const want = ['Recommended12', 'Saved5', 'Applied7', 'External3']
  await open()
  expect(badges()).toEqual(want)
  for (const name of ['Saved', 'Applied', 'External']) {
    await click(tab(name))
    expect(badges()).toEqual(want)
  }
})
