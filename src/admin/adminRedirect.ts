export function safeAdminDestination(value: string | null, base: string): string {
  if (!value || !value.startsWith(`${base}/`) && value !== base || value.startsWith('//') || value.includes('\\') || value.includes('#')) return base
  try { const parsed = new URL(value, 'http://internal.local'); return parsed.origin === 'http://internal.local' && (parsed.pathname === base || parsed.pathname.startsWith(`${base}/`)) && !parsed.pathname.startsWith(`${base}/login`) ? parsed.pathname + parsed.search : base }
  catch { return base }
}
