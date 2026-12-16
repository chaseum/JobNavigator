// The comma separated preference fields keep what is being typed.
import { useState } from 'react'
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ListInput } from '../screens/JobPreferences'

function Host() {
  const [list, setList] = useState(['Austin'])
  return (
    <>
      <ListInput value={list} onChange={setList} ariaLabel="places" />
      <output>{JSON.stringify(list)}</output>
      <button type="button" onClick={() => setList([])}>clear</button>
    </>
  )
}

const typeOn = (box, chars) => {
  for (const ch of chars) fireEvent.change(box, { target: { value: box.value + ch } })
}

describe('ListInput', () => {
  it('lets a space and a comma be typed, one key at a time', () => {
    const { container } = render(<Host />)
    const box = screen.getByLabelText('places')
    typeOn(box, ', New York')
    expect(box.value).toBe('Austin, New York')
    expect(container.querySelector('output').textContent).toBe('["Austin","New York"]')
  })
  it('follows a change made elsewhere', () => {
    render(<Host />)
    const box = screen.getByLabelText('places')
    fireEvent.click(screen.getByText('clear'))
    expect(box.value).toBe('')
  })
})
