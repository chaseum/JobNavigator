// Sign-in, first-run tour and sidebar: no lost answers, no false "healthy", usable from the keyboard.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import axios from 'axios'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api'
import App from '../App'
import Shell from '../Shell'
import WelcomeModal from '../WelcomeModal'
import { ToastStack } from '../Toast'
import { useJobPreferences } from '../jobPrefs'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
vi.mock('axios', () => ({ default: { post: vi.fn() } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const PREFS = { countries: ['US'], locations: [], job_functions: [], levels: [], job_types: [], work_models: [], companies: [], excluded_companies: [], industries: [], date_posted_days: 7, sponsorship: 'any', title_query: '' }
const opt = [{ id: 'entry', label: 'Entry' }]
const DOC = { preferences: PREFS, taxonomy: { job_functions: opt, levels: opt, job_types: opt, work_models: opt, industries: opt, countries: opt } }

let routes
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  routes = { '/health/entities': {}, '/profile': {}, '/job-preferences': DOC }
  api.get.mockImplementation(async (url) => {
    const r = routes[url]
    return { data: typeof r === 'function' ? r() : (r ?? []) }
  })
  api.post.mockResolvedValue({ data: {} })
  axios.post.mockResolvedValue({ data: { ok: true } })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const fail = (status) => () => { throw Object.assign(new Error('x'), { response: { status, data: {} } }) }
const shell = async () => {
  render(
    <MemoryRouter initialEntries={['/a']}><Routes><Route path="/" element={<Shell />}>
      <Route path="a" element={<Link to="/b">go</Link>} /><Route path="b" element={<i>there</i>} />
    </Route></Routes></MemoryRouter>)
  await wait()
}

it('Shell: failed health requests do not read as healthy', async () => {
  routes['/health/entities'] = fail(500)
  routes['/monitor/history'] = [{ status: 'completed', finished_at: '2026-12-01T00:00:00Z' }]
  await shell()
  expect(screen.queryByText(/Scraper healthy|No scrape recorded/)).toBeNull()
})

it('Shell: health and name are read again on the next screen', async () => {
  await shell()
  expect(screen.getByText('No scrape recorded yet')).toBeTruthy()
  routes['/health/entities'] = { companies: [{}], searches: [] }
  routes['/profile'] = { identity: { contact: { first_name: 'Ada', last_name: 'L' } } }
  fireEvent.click(screen.getByText('go')); await wait()
  expect(screen.getByText('1 source needs attention')).toBeTruthy()
  expect(screen.getByText('Ada L')).toBeTruthy()
})

const toPrefs = async (onClose = vi.fn()) => {
  render(<MemoryRouter><WelcomeModal onClose={onClose} /></MemoryRouter>); await wait()
  fireEvent.keyDown(screen.getByText('Say what you are looking for').closest('[role="button"]'), { key: 'Enter' }); await wait()
  return onClose
}

it('Welcome: steps open from the keyboard, and a failed load offers a retry', async () => {
  routes['/job-preferences'] = fail(500)
  await toPrefs()
  routes['/job-preferences'] = DOC
  fireEvent.click(screen.getByText('Try again')); await wait()
  expect(screen.getByText('Start finding jobs →')).toBeTruthy()
})

it('Welcome: a refused save keeps the form open and says so', async () => {
  api.patch.mockRejectedValue({ response: { status: 500, data: { detail: 'Disk full' } } })
  const onClose = await toPrefs()
  fireEvent.click(screen.getAllByLabelText(/^Entry/)[0])
  fireEvent.click(screen.getByText('Start finding jobs →')); await wait()
  expect(api.patch).toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toBe('Disk full')
})

it('Preferences: a pick made while a save is on the wire is not dropped', async () => {
  const sent = []
  api.patch.mockImplementation((_, changes) => new Promise((r) => sent.push([changes, () => r({ data: { preferences: { ...PREFS, ...changes } } })])))
  const { result } = renderHook(() => useJobPreferences()); await wait()
  act(() => result.current.toggle('levels', 'a')); await wait(550)
  act(() => result.current.toggle('levels', 'b'))
  await act(async () => { sent[0][1]() })
  act(() => result.current.toggle('levels', 'c')); await wait(550)
  expect(sent[1][0].levels).toEqual(['a', 'b', 'c'])
})

it('App: signing in again does not replay the tour', async () => {
  localStorage.setItem('jobnavigator_welcomed', '1'); localStorage.setItem('jobnavigator_newui_seen', '2.0.0')
  axios.post.mockRejectedValueOnce({ response: { status: 401 } })
  const view = render(<App />); await wait()
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k' } })
  fireEvent.submit(screen.getByRole('dialog', { name: 'Sign in' })); await wait()
  expect(screen.getByText('Signed in')).toBeTruthy()
  view.unmount()          // the page reloads after a sign-in
  render(<App />); await wait()
  expect(screen.queryByText('Welcome to JobNavigator')).toBeNull()
})

it('Toast: Undo and dismiss work from the keyboard', () => {
  const onAction = vi.fn(); const onClose = vi.fn()
  render(<ToastStack toasts={[{ id: '1', kind: 'undo', msg: 'Deleted', action: 'Undo', onAction }]} onClose={onClose} />)
  fireEvent.keyDown(screen.getByText('Undo'), { key: 'Enter' })
  expect(onAction).toHaveBeenCalledTimes(1)
  fireEvent.keyDown(screen.getByLabelText('Dismiss'), { key: 'Enter' })
  expect(onClose).toHaveBeenCalledTimes(2)
})
