import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

export interface AdminUser { id: string; name: string; email: string; role: 'admin'; status: 'active' }
type AuthState = { status: 'loading' | 'guest' | 'ready' | 'error'; user: AdminUser | null }
interface AuthContextValue extends AuthState {
  refresh: (silent?: boolean) => Promise<void>
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const apiBase = (import.meta.env.PROD && !import.meta.env.VITEST ? '' : (import.meta.env.VITE_ADMIN_API_URL || 'http://localhost:3001')).replace(/\/$/, '')
let csrfToken: string | null = null
const AuthContext = createContext<AuthContextValue | null>(null)

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${apiBase}/api/v1${path}`, { ...init, credentials: 'include', headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } })
}

async function getCsrf(): Promise<string> {
  if (csrfToken) return csrfToken
  const response = await api('/auth/csrf')
  if (!response.ok) throw new Error('connection')
  const body = await response.json() as { csrfToken?: string }
  if (!body.csrfToken) throw new Error('connection')
  csrfToken = body.csrfToken
  return csrfToken
}

async function postWithCsrf(path: string, body?: string): Promise<Response> {
  let token = await getCsrf()
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await api(path, { method: 'POST', headers: { 'X-CSRF-Token': token }, ...(body ? { body } : {}) })
    if (response.status !== 403 || attempt === 1) return response
    csrfToken = null
    token = await getCsrf()
  }
  throw new Error('connection')
}

export async function adminRequest(path: string, init: RequestInit = {}): Promise<Response> {
  if (!init.method || ['GET', 'HEAD'].includes(init.method.toUpperCase())) return api(path, init)
  let token = await getCsrf()
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await api(path, { ...init, headers: { ...init.headers, 'X-CSRF-Token': token } })
    if (response.status !== 403 || attempt === 1) return response
    csrfToken = null
    token = await getCsrf()
  }
  throw new Error('connection')
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const isAdmin = /^\/(?:en\/)?admin(?:\/|$)/.test(location.pathname)
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null })
  const refresh = useCallback(async (silent = false) => {
    if (!silent) setState({ status: 'loading', user: null })
    try {
      const response = await api('/auth/me')
      if (response.status === 401) { csrfToken = null; setState({ status: 'guest', user: null }); return }
      if (!response.ok) throw new Error('connection')
      const result = await response.json() as { user: AdminUser }
      setState({ status: 'ready', user: result.user })
    } catch { setState({ status: 'error', user: null }) }
  }, [])
  useEffect(() => { if (isAdmin) void refresh() }, [refresh, isAdmin])
  useEffect(() => {
    const check = () => { if (isAdmin && document.visibilityState === 'visible') void refresh(true) }
    document.addEventListener('visibilitychange', check)
    const timer = isAdmin ? window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(true) }, 60_000) : null
    return () => { document.removeEventListener('visibilitychange', check); if (timer) window.clearInterval(timer) }
  }, [refresh, isAdmin])
  const login = useCallback(async (email: string, password: string) => {
    let response: Response
    try { response = await postWithCsrf('/auth/login', JSON.stringify({ email, password })) }
    catch { throw new Error('connection') }
    if (response.status === 401 || response.status === 429 || response.status === 400) throw new Error(response.status === 429 ? 'rate' : 'credentials')
    if (!response.ok) throw new Error('connection')
    const result = await response.json() as { user: AdminUser; csrfToken?: string }
    csrfToken = result.csrfToken || null
    setState({ status: 'ready', user: result.user })
  }, [])
  const logout = useCallback(async () => {
    let response: Response
    try { response = await postWithCsrf('/auth/logout') }
    catch { throw new Error('connection') }
    if (!response.ok && response.status !== 401) throw new Error('connection')
    csrfToken = null
    setState({ status: 'guest', user: null })
  }, [])
  const value = useMemo(() => ({ ...state, refresh, login, logout }), [state, refresh, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAdminAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AdminAuthProvider is missing')
  return value
}

export function AdminGate({ children }: { children: ReactNode }) {
  const auth = useAdminAuth()
  const location = useLocation()
  const en = location.pathname.startsWith('/en/')
  const base = en ? '/en/admin' : '/admin'
  if (auth.status === 'loading') return <div className="admin-auth-state" role="status">{en ? 'Checking admin session…' : 'جارٍ التحقق من جلسة الإدارة…'}</div>
  if (auth.status === 'error') return <div className="admin-auth-state" role="alert"><p>{en ? 'Could not reach the server.' : 'تعذّر الاتصال بالخادم.'}</p><button type="button" onClick={() => void auth.refresh()}>{en ? 'Retry' : 'إعادة المحاولة'}</button></div>
  if (auth.status === 'guest') return <Navigate to={`${base}/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return children
}
