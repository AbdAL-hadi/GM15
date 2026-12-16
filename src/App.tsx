import { Suspense, lazy, useLayoutEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './thetia/Layout'
import Home from './thetia/Home'
import { useLang } from './thetia/i18n'
import { AdminAuthProvider, AdminGate } from './admin/adminAuth'

const Shop = lazy(() => import('./thetia/Shop'))
const Product = lazy(() => import('./thetia/Product'))
const Quiz = lazy(() => import('./thetia/Quiz'))
const Wishlist = lazy(() => import('./thetia/Wishlist'))
const Refill = lazy(() => import('./thetia/Refill'))
const Story = lazy(() => import('./thetia/Story'))
const Contact = lazy(() => import('./thetia/Contact'))
const Account = lazy(() => import('./thetia/Account'))
const AdminTeam = lazy(() => import('./admin/AdminTeam'))
const AdminContent = lazy(() => import('./admin/SiteEditor'))
const AdminLayout = lazy(() => import('./admin/AdminLayout'))
const AdminLogin = lazy(() => import('./admin/AdminLogin'))
const AdminPage = lazy(() => import('./admin/AdminPage'))
const AdminProducts = lazy(() => import('./admin/AdminProducts'))
const AdminProductForm = lazy(() => import('./admin/AdminProductForm'))
const AdminInventory = lazy(() => import('./admin/AdminInventory'))
const AdminOrders = lazy(() => import('./admin/AdminOrders'))
const AdminOrderDetail = lazy(() => import('./admin/AdminOrderDetail'))
const AdminAnalytics = lazy(() => import('./admin/AdminAnalytics'))
const AdminExperience = lazy(() => import('./admin/AdminExperience'))

/* The notes wheel now lives only on the home page; old /notes links land on that section. */
function NotesRedirect() {
  const { to } = useLang()
  return <Navigate to={`${to('/')}#notes-wheel`} replace />
}

function Loading() {
  const { t } = useLang()
  return <div className="page-loading">{t('loading')}</div>
}

function DocumentLanguage() {
  const { lang, dir } = useLang()
  useLayoutEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
  }, [lang, dir])
  return null
}

const pages = <>
  <Route index element={<Home />} />
  <Route path="shop" element={<Shop />} />
  <Route path="p/:slug" element={<Product />} />
  <Route path="choose" element={<Quiz />} />
  <Route path="notes" element={<NotesRedirect />} />
  <Route path="wishlist" element={<Wishlist />} />
  <Route path="refill" element={<Refill />} />
  <Route path="story" element={<Story />} />
  <Route path="contact" element={<Contact />} />
  <Route path="account" element={<Account />} />
</>

const adminPages = <>
  <Route index element={<AdminAnalytics mode="dashboard" />} />
  <Route path="products" element={<AdminProducts />} />
  <Route path="products/new" element={<AdminProductForm />} />
  <Route path="products/:slug/edit" element={<AdminProductForm />} />
  <Route path="inventory" element={<AdminInventory />} />
  <Route path="orders" element={<AdminOrders />} />
  <Route path="orders/:orderId" element={<AdminOrderDetail />} />
  <Route path="reports" element={<AdminAnalytics mode="reports" />} />
  <Route path="experience" element={<AdminExperience />} />
  <Route path="content" element={<AdminContent />} />
  <Route path="team" element={<AdminTeam />} />
  <Route path="*" element={<AdminPage section="missing" />} />
</>

export default function App() {
  return <BrowserRouter><DocumentLanguage /><AdminAuthProvider><Suspense fallback={<Loading />}><Routes>
    <Route path="admin/login" element={<AdminLogin />} />
    <Route path="en/admin/login" element={<AdminLogin />} />
    <Route path="admin" element={<AdminGate><AdminLayout /></AdminGate>}>{adminPages}</Route>
    <Route path="en/admin" element={<AdminGate><AdminLayout /></AdminGate>}>{adminPages}</Route>
    <Route element={<Layout />}>
      {pages}
      <Route path="en">{pages}</Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes></Suspense></AdminAuthProvider></BrowserRouter>
}
