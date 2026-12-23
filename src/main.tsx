import { createRoot } from 'react-dom/client'
import { useState, useEffect, lazy, Suspense } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { SignIn } from './Login'
import { api, useBrand, useApp, client, type Login } from './api'
import './style.css'
const Shell = lazy(() => import('./Workspace'))
function Toast() {
  const message = useApp((s) => s.message)
  return message ? (
    <div className="toast" role="status">
      {message}
    </div>
  ) : null
}
function App() {
  const brand = useBrand(),
    login = useApp((s) => s.login),
    [ready, set] = useState(false)
  useEffect(() => {
    if (!brand.isSuccess || ready) return
    api<Login>('/me')
      .then((login) => useApp.setState({ login }))
      .catch(() => {})
      .finally(() => set(true))
  }, [brand.isSuccess, ready])
  useEffect(() => {
    const b = brand.data
    if (b) {
      document.title = b.title
      document.documentElement.style.setProperty('--brand', b.primary)
      document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href = b.favicon || '/mark.svg'
    }
  }, [brand.data])
  if (brand.error)
    return (
      <div className="welcome">
        <span role="status">Waiting for Tickroom. Retrying automatically.</span>
        <button onClick={() => brand.refetch()}>Try again</button>
      </div>
    )
  if (!ready || !brand.data) return <div className="welcome">Opening workspace…</div>
  return (
    <>
      <Routes>
        <Route
          path="/login"
          element={login ? <Navigate to="/" replace /> : <SignIn brand={brand.data} />}
        />
        <Route
          path="/*"
          element={
            login ? (
              <Suspense fallback={<div className="welcome">Opening terminal…</div>}>
                <Shell brand={brand.data} login={login} />
              </Suspense>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
      <Toast />
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>
)
