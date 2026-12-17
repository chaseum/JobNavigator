// Career Evidence and Persona both rewrite whole nodes, so each must start from the newest copy.
import { it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import Persona from '../screens/Persona'
import Profile from '../screens/Profile'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
beforeEach(() => { localStorage.clear(); api.patch.mockReset().mockResolvedValue({ data: {} }) })
afterEach(cleanup)
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })

it('two quick identity edits are both saved, and the second field keeps its text', async () => {
  localStorage.setItem('jn_profile_section', 'personal')
  let version = 0
  api.get.mockImplementation(async () => ({ data: { identity: { contact: {} }, facts: [], schema: {}, profile_version: `v${version++}`, resume_count: 0 } }))
  render(<MemoryRouter><Profile /></MemoryRouter>)
  await settle()
  const [first, last] = screen.getAllByRole('textbox')
  fireEvent.change(first, { target: { value: 'Ada' } }); fireEvent.blur(first)
  fireEvent.change(last, { target: { value: 'Love' } })
  fireEvent.blur(last)
  expect(api.patch).toHaveBeenLastCalledWith('/persona', { contact: { first_name: 'Ada', last_name: 'Love' } })
  fireEvent.change(last, { target: { value: 'Lovelace' } })
  await settle()
  expect(screen.getAllByRole('textbox')[1].value).toBe('Lovelace')
})

it('answers the extension added are shown on return, so the next save keeps them', async () => {
  let bank = [{ question: 'Q1', answer: 'A1' }]
  api.get.mockImplementation(async () => ({ data: { contact: {}, resume_content: {}, qa_bank: bank } }))
  render(<MemoryRouter><Persona /></MemoryRouter>)
  await settle()
  bank = [...bank, { question: 'Q2', answer: 'A2' }]
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  await settle()
  expect(screen.getByText('2 answers')).toBeTruthy()
})
