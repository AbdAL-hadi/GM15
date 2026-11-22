import { describe, expect, it } from 'vitest'
import { safeAdminDestination } from './adminRedirect'

describe('admin return path', () => {
  it('returns only same-language internal admin paths', () => {
    expect(safeAdminDestination('/admin/products?status=draft', '/admin')).toBe('/admin/products?status=draft')
    expect(safeAdminDestination('/en/admin/orders', '/en/admin')).toBe('/en/admin/orders')
    for (const value of ['https://evil.example', '//evil.example', '/admin/login', '/en/admin/products', '/admin/../../shop', '/admin/products#fragment', '/admin\\evil']) {
      expect(safeAdminDestination(value, '/admin')).toBe('/admin')
    }
  })
})
