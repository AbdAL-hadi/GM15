import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAdminAuth } from './adminAuth'
import { safeAdminDestination } from './adminRedirect'
import './admin.css'

export default function AdminLogin() {
  const location = useLocation()
  const navigate = useNavigate()
  const en = location.pathname.startsWith('/en/')
  const base = en ? '/en/admin' : '/admin'
  const auth = useAdminAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { document.documentElement.lang = en ? 'en' : 'ar'; document.documentElement.dir = en ? 'ltr' : 'rtl'; document.title = en ? 'Admin login — THETIA' : 'دخول الإدارة — THETIA' }, [en])
  useEffect(() => { if (auth.status === 'ready') navigate(safeAdminDestination(new URLSearchParams(location.search).get('next'), base), { replace: true }) }, [auth.status, navigate, location.search, base])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { await auth.login(email, password); navigate(safeAdminDestination(new URLSearchParams(location.search).get('next'), base), { replace: true }) }
    catch (failure) {
      const key = failure instanceof Error ? failure.message : 'connection'
      setError(key === 'credentials' ? en ? 'Email or password is incorrect.' : 'البريد أو كلمة المرور غير صحيحة.' : key === 'rate' ? en ? 'Too many attempts. Try again later.' : 'محاولات كثيرة. حاول لاحقًا.' : en ? 'Could not reach the server. Try again.' : 'تعذّر الاتصال بالخادم. حاول مجددًا.')
    } finally { setBusy(false) }
  }
  return <main className="admin-login" dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>
    <form onSubmit={e => void submit(e)}><strong className="admin-login-brand">THETIA</strong><span>{en ? 'ADMIN PANEL' : 'لوحة الإدارة'}</span><h1>{en ? 'Admin login' : 'تسجيل دخول الإدارة'}</h1>
      <label htmlFor="admin-email">{en ? 'Email' : 'البريد الإلكتروني'}</label><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
      <label htmlFor="admin-password">{en ? 'Password' : 'كلمة المرور'}</label><div className="admin-password"><input id="admin-password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /><button type="button" aria-label={en ? show ? 'Hide password' : 'Show password' : show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}<button className="admin-login-submit" type="submit" disabled={busy}>{busy ? en ? 'Signing in…' : 'جارٍ الدخول…' : en ? 'Sign in' : 'تسجيل الدخول'}</button>
      <a href={en ? '/en/' : '/'}>{en ? 'Back to store' : 'العودة للمتجر'}</a>
    </form>
  </main>
}
