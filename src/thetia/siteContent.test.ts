import { describe, expect, it } from 'vitest'
import { defaults, validSite } from './siteContent'

describe('browser-only content settings', () => {
  it('round trips bilingual content with reordered sections', () => {
    const draft = {
      ...defaults,
      ar: { ...defaults.ar, announcement: 'مرحبًا' },
      order: [...defaults.order].reverse(),
      hidden: ['winter'],
    }
    expect(validSite(JSON.parse(JSON.stringify(draft)))).toBe(true)
  })
  it('rejects unsafe media and off-site button destinations', () => {
    for (const image of ['javascript:alert(1)', '//example.com', 'data:text/html,test', '/\\example.com']) {
      expect(validSite({ ...defaults, image })).toBe(false)
    }
    expect(validSite({ ...defaults, target: 'https://example.com' })).toBe(false)
  })
  it('rejects duplicate, missing and completely hidden sections', () => {
    expect(validSite({ ...defaults, order: defaults.order.map(() => 'hero') })).toBe(false)
    expect(validSite({ ...defaults, order: [] })).toBe(false)
    expect(validSite({ ...defaults, hidden: defaults.order })).toBe(false)
  })
  it('rejects malformed imports', () => {
    for (const data of [null, {}, { ...defaults, en: {} }, { ...defaults, phone: 'abc' }]) {
      expect(validSite(JSON.parse(JSON.stringify(data)))).toBe(false)
    }
  })
})
