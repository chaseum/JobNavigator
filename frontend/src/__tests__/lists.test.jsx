// What the Resume and Cover Letters lists say about each row.
import { it, expect, vi, afterEach } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api'
import Resumes from '../screens/Resumes'
import CoverLetters from '../screens/CoverLetters'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }))
afterEach(cleanup)
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })

it('role bases carry their role, and the universal base is the primary one', async () => {
  const base = { kind: 'base', status: 'accepted' }
  const rows = [
    { ...base, id: 'd', created_at: '2026-12-03', role_family: 'data_ml', role_family_label: 'Data / Machine Learning' },
    { ...base, id: 'u', created_at: '2026-12-01', role_family: null, role_family_label: null },
  ]
  api.get.mockImplementation(async (url) => ({ data: url === '/resume-versions' ? rows : {} }))
  render(<MemoryRouter><Resumes /></MemoryRouter>)
  await settle()
  expect(screen.getByText('Data / Machine Learning base v1')).toBeTruthy()
  expect(screen.getByText('★ Primary').closest('tr').textContent).toContain('Base résumé v1')
})

it('a letter for a withdrawn application is archived, not counted as live', async () => {
  const letters = [{ id: '1', name: 'Open', stage: 'recruiter_screen', updated_at: '2026-12-01' }, { id: '2', name: 'Gone', stage: 'withdrawn', updated_at: '2026-12-01' }]
  api.get.mockImplementation(async (url) => ({ data: url === '/cover-letters' ? letters : url === '/jobs' ? { jobs: [] } : url === '/persona' || url === '/settings' ? {} : [] }))
  render(<MemoryRouter><CoverLetters /></MemoryRouter>)
  await settle()
  expect(screen.getByText('2 letters · 1 live application')).toBeTruthy()
  expect(screen.getByText('recruiter screen')).toBeTruthy()
  expect(screen.queryByText('Gone')).toBeNull()
})
