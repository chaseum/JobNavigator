// Career Evidence: a failure is said out loud, and nothing is claimed that was not looked up.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import Profile from '../screens/Profile'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const click = async (el) => { fireEvent.click(el); await wait() }
const fact = (id, extra) => ({ id, ref: `project_${id}`, kind: 'project', data: { name: `P${id}` }, verified: false, source: 'cv.pdf', ...extra })

let routes
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear()
  routes = {
    '/profile': { facts: [fact(1), fact(2)], identity: {}, schema: { project: [{ name: 'name', type: 'text' }], achievement: [] }, resume_count: 0, open_conflicts: 0, profile_version: 1 },
    '/profile/resumes': { sources: [] }, '/profile/conflicts': [], '/profile/knowledge/search': { results: [] },
  }
  api.get.mockImplementation(async (url) => { if (routes[url] instanceof Error) throw routes[url]; return { data: routes[url] ?? [] } })
  api.post.mockResolvedValue({ data: { accepted: [1], skipped: [], rejected: [] } })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const open = async (section) => {
  if (section) localStorage.setItem('jn_profile_section', section)
  render(<MemoryRouter><Profile /></MemoryRouter>); await wait()
}

it('files picked in the dialog are uploaded, though the input is cleared for the next pick', async () => {
  await open()
  const input = document.querySelector('input[type=file]')
  const live = [new File(['x'], 'cv.pdf')]                                   // a browser empties the same list on reset
  Object.defineProperty(input, 'files', { get: () => live })
  Object.defineProperty(input, 'value', { set: () => { live.length = 0 }, get: () => '' })
  fireEvent.change(input); await wait()
  expect(api.post).toHaveBeenCalledWith('/profile/resumes', expect.anything(), expect.anything())
})

it('the search says "no match" only after a search that found nothing', async () => {
  await open()
  const none = () => screen.queryByText('No indexed evidence matched.')
  fireEvent.change(screen.getByLabelText('Search Knowledge Bank'), { target: { value: 'aws' } })
  expect(none()).toBeNull()
  await click(screen.getByText('Search'))
  expect(none()).toBeTruthy()
  routes['/profile/knowledge/search'] = new Error('down')
  await click(screen.getByText('Search'))
  expect(none()).toBeNull()
  expect(screen.getByText(/Search failed/)).toBeTruthy()
})

it('a library or conflict list that did not load does not read as empty', async () => {
  routes['/profile/resumes'] = routes['/profile/conflicts'] = new Error('down')
  await open()
  expect(screen.queryByText('No Knowledge Bank documents uploaded yet.')).toBeNull()
  expect(screen.getByText(/Couldn’t load your documents/)).toBeTruthy()
  await click(screen.getByText('Conflicts'))
  expect(screen.getByText(/Couldn’t load the conflicts/)).toBeTruthy()
})

it('a refused confirm or delete is reported, and the selection is kept', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  await open('project')
  api.post.mockRejectedValue(new Error('down')); api.delete.mockRejectedValue(new Error('down'))
  await click(screen.getByText('Select all'))
  await click(screen.getByText('Confirm 2'))
  expect(screen.getByText('Could not confirm')).toBeTruthy()
  expect(screen.getByText('Confirm 2')).toBeTruthy()
  await click(screen.getAllByText('Delete')[0])
  expect(screen.getByText('Could not delete')).toBeTruthy()
})

it('a fact confirmed on its own card leaves the selection', async () => {
  await open('project')
  await click(screen.getByText('Select all'))
  routes['/profile'] = { ...routes['/profile'], facts: [fact(1, { verified: true }), fact(2)] }
  await click(screen.getAllByText('Confirm')[0])
  expect(screen.getByText('Confirm 1')).toBeTruthy()
})

it('a double click on Save adds the fact once', async () => {
  await open('project')
  api.post.mockReturnValue(new Promise(() => {}))
  await click(screen.getByText('+ Add Projects'))
  const save = screen.getByText('Save')
  await click(save); await click(save)
  expect(api.post).toHaveBeenCalledTimes(1)
})

it('an unknown remembered section opens the library, and Space works on the section list', async () => {
  await open('retired-section')
  expect(screen.getByText('Drop career documents here')).toBeTruthy()
  fireEvent.keyDown(screen.getByText('Conflicts').closest('[role=button]'), { key: ' ' }); await wait()
  expect(screen.getByText(/Nothing to resolve/)).toBeTruthy()
})
