// Searches and Companies: Escape closes one layer, and state that was already saved stays saved.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import Companies from '../screens/Companies'
import Searches from '../screens/Searches'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })
const escape = () => act(async () => { fireEvent.keyDown(document, { key: 'Escape' }) })
const click = async (el) => { fireEvent.click(el); await settle() }

let company
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear()
  company = { id: 'c1', name: 'Acme', active: true, scrape_urls: [], aliases: [] }
  const search = { id: 's1', name: 'Backend', active: false, search_mode: 'keyword', sources: ['linkedin'] }
  api.get.mockImplementation(async (url) => ({ data: url === '/companies' ? [{ ...company }] : url === '/searches' ? [search] : url === '/health/entities' || url === '/persona' ? {} : [] }))
  api.patch.mockImplementation(async (url, body) => { Object.assign(company, body); return { data: {} } })
  api.post.mockResolvedValue({ data: {}, status: 200 })
  api.delete.mockResolvedValue({ data: {} })
})
afterEach(cleanup)

const openDrawer = async () => {
  render(<MemoryRouter><Companies /></MemoryRouter>)
  await settle()
  await click(screen.getByText('Acme'))
}

it('Companies: Escape asks before dropping an edit, and Escape again keeps the edit', async () => {
  await openDrawer()
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Acme Corp' } })
  await escape()
  expect(screen.getAllByText('Discard changes?').length).toBeGreaterThan(0)
  await escape()
  expect(screen.queryByText('Discard changes?')).toBeNull()
  expect(screen.getByLabelText('Display name').value).toBe('Acme Corp')
})

it('Companies: Escape closes a test result, not the drawer under it', async () => {
  await openDrawer()
  api.post.mockResolvedValueOnce({ data: { error: 'board is down' } })
  await click(screen.getByText('Test scrape'))
  expect(screen.getByText('board is down')).toBeTruthy()
  await escape()
  expect(screen.queryByText('board is down')).toBeNull()
  expect(screen.getByLabelText('Display name')).toBeTruthy()
  await escape()
  expect(screen.queryByLabelText('Display name')).toBeNull()
})

it('Companies: making a company inactive is saved, so closing the drawer does not ask to discard it', async () => {
  await openDrawer()
  await click(screen.getByText(/^Make inactive/))
  expect(api.patch).toHaveBeenCalledWith('/companies/c1', { active: false })
  expect(screen.getByText('Make active')).toBeTruthy()
  await escape()
  expect(screen.queryByText('Discard changes?')).toBeNull()
  expect(screen.queryByLabelText('Display name')).toBeNull()
})

it('Companies: a delete refreshes the rail counts', async () => {
  const bump = vi.fn(); window.addEventListener('jn:counts-changed', bump)
  render(<MemoryRouter><Companies /></MemoryRouter>)
  await settle()
  await click(screen.getByTitle('More actions'))
  await click(screen.getByText('Delete company'))
  await click(screen.getByText('Delete'))
  window.removeEventListener('jn:counts-changed', bump)
  expect(api.delete).toHaveBeenCalledWith('/companies/c1')
  expect(bump).toHaveBeenCalled()
})

it('Searches: Escape on the delete dialog keeps the open editor', async () => {
  render(<MemoryRouter><Searches /></MemoryRouter>)
  await settle()
  await click(screen.getByText('Backend'))
  await click(screen.getByTitle('More actions'))
  await click(screen.getByText('Delete search'))
  expect(screen.getAllByText('Delete “Backend”?').length).toBeGreaterThan(0)
  await escape()
  expect(screen.queryByText('Delete “Backend”?')).toBeNull()
  expect(screen.getByText('Save changes')).toBeTruthy()
})

it('Searches: a copy of a paused search is paused, and a keyword test may take minutes', async () => {
  render(<MemoryRouter><Searches /></MemoryRouter>)
  await settle()
  await click(screen.getByTitle('More actions'))
  await click(screen.getByText('Duplicate'))
  expect(api.post.mock.calls[0]).toMatchObject(['/searches', { name: 'Backend (copy)', active: false }])
  await click(screen.getByText('Test'))
  expect(api.post.mock.calls[1][2].timeout).toBeGreaterThanOrEqual(300000)
})
