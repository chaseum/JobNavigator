// Undo on a real application must put back everything autofill wrote, not only the first pass.
import { it, expect, beforeAll, vi } from 'vitest'
import '../../../extension/lib/autofill_match.js'

const settle = () => vi.advanceTimersByTimeAsync(2000)
const $ = s => document.querySelector(s)
const checked = name => $(`input[name="${name}"]:checked`)?.value

beforeAll(async () => {
  vi.useFakeTimers()
  HTMLElement.prototype.getBoundingClientRect = () => ({ width: 10, height: 10, left: 0, top: 0, right: 10, bottom: 10 })
  Object.defineProperty(document.documentElement, 'scrollWidth', { value: 100 })
  Object.defineProperty(document.documentElement, 'scrollHeight', { value: 100 })
  window.scrollTo = () => {}
  vi.stubGlobal('CSS', { escape: s => s })
  // jsdom has no DataTransfer and no way to set input.files
  vi.stubGlobal('DataTransfer', class { files = []; items = { add: f => this.files.push(f) } })
  document.body.innerHTML = `
    <label for="fn">First name</label><input id="fn" value="typed by me">
    <label for="why">Why do you want this job</label><textarea id="why"></textarea>
    <label for="shift">Preferred working shift</label><select id="shift"><option value="">Select</option><option value="d">Day</option><option value="n">Night</option></select>
    <label for="nick">Moniker at your workplace</label><input id="nick">
    <fieldset><legend>Willing to travel often</legend><label><input type="radio" name="travel" value="y">Yes</label><label><input type="radio" name="travel" value="n">No</label></fieldset>
    <fieldset><legend>Willing to move house</legend><label><input type="radio" name="move" value="y">Yes</label><label><input type="radio" name="move" value="n" checked>No</label></fieldset>
    <input type="file" name="resume">`
  const file = $('input[type="file"]')
  let files = []
  Object.defineProperty(file, 'files', { get: () => files, set: v => { files = v } })
  Object.defineProperty(file, 'value', { get: () => '', set: () => { files = [] } })
  // setNativeValue goes through the prototype setter, so give this one input its own there too
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  Object.defineProperty(HTMLInputElement.prototype, 'value', { ...proto, set(v) { if (this === file) files = []; else proto.set.call(this, v) } })

  const answer = q => /why/i.test(q) ? 'Because' : /shift/i.test(q) ? 'Night' : /travel|move/i.test(q) ? 'Yes' : null
  const replies = {
    autofill_config: () => ({ config: { answers: { first_name: 'Ada', nickname: 'Countess' }, schema: { first_name: { kind: 'text' }, nickname: { kind: 'text' } }, field_patterns: { first_name: ['first name'] } } }),
    job_context: () => ({ job: { id: 1 }, resume_version: { id: 2 } }),
    resume_pdf: () => ({ base64: btoa('pdf') }),
    answer_lookup: m => ({ results: m.questions.map(q => answer(q) ? { match: { id: 1, answer: answer(q) } } : {}) }),
    map_fields: m => ({ mappings: m.fields.filter(f => /moniker/i.test(f.label)).map(f => ({ field_id: f.id, key: 'nickname' })) }),
  }
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: (m, cb) => cb((replies[m.type] || (() => ({})))(m)) },
    storage: { sync: { get: (k, cb) => cb({ structuredAutofillEnabled: true }) }, onChanged: { addListener: () => {} } },
  })
  await import('../../../extension/content_autofill_fill.js')
  await settle()
})

it('restores every field, also after filling twice, and leaves my own choice alone', async () => {
  const ui = [...document.documentElement.children].find(e => e.shadowRoot).shadowRoot
  for (let i = 0; i < 2; i++) { ui.getElementById('af-pill').click(); await settle() }
  expect([$('#fn').value, $('#why').value, $('#shift').value, $('#nick').value, checked('travel'), $('input[type="file"]').files.length])
    .toEqual(['Ada', 'Because', 'n', 'Countess', 'y', 1])
  expect(checked('move')).toBe('n')

  ui.getElementById('af-undo').click()
  expect([$('#fn').value, $('#why').value, $('#shift').value, $('#nick').value, checked('travel'), $('input[type="file"]').files.length])
    .toEqual(['typed by me', '', '', '', undefined, 0])
  expect(checked('move')).toBe('n')
  expect($('#why').title).toBe('')
  expect($('input[name="travel"]').title).toMatch(/Check it/)
})
