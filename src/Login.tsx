import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useState } from 'react'
import { ArrowRight, LockKeyhole, Mail, Eye, EyeOff } from 'lucide-react'
import { api, useApp, type Login } from './api'
import { email, password, type Branding } from './contracts/contracts'
export function Mark({ brand }: { brand: Branding }) {
  return (
    <div className="brand">
      <img alt="" src={brand.logo || '/mark.svg'} />
      {brand.title}
    </div>
  )
}
const schema = z.object({ email, password })
export function SignIn({ brand }: { brand: Branding }) {
  const [visible, show] = useState(false),
    [reset, toggle] = useState(false),
    [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })
  const submit = handleSubmit(async (data) => {
    try {
      useApp.setState({ login: await api<Login>('/login', 'POST', data) })
    } catch (e) {
      setError(String(e))
    }
  })
  return (
    <main className="signin">
      <section>
        <Mark brand={brand} />
        <div>
          <small>SIMULATED MARKETS &nbsp; / &nbsp; CLASSROOM TRAINING</small>
          <h1>
            Practise in a<br />
            moving market.
          </h1>
          <p>Trade fictional stocks with virtual capital in your classroom.</p>
        </div>
        <svg viewBox="0 0 800 280" aria-hidden="true">
          {Array.from({ length: 57 }, (_, i) => {
            const f = (x: number) =>
              230 - 3 * x + 29 * Math.sin(x / 4) + 13 * Math.sin(x * 0.63) + 11 * Math.cos(x * 2.4)
            const a = f(i),
              b = f(i + 1),
              c = b < a ? '#29d5aa' : '#ff6478'
            return (
              <g key={i} fill={c} stroke={c}>
                <path
                  d={'M' + (i * 14 + 5) + ' ' + (Math.min(a, b) - 10) + 'v' + (Math.abs(a - b) + 23)}
                />
                <rect
                  x={i * 14 + 1}
                  y={Math.min(a, b)}
                  width={8}
                  height={Math.max(2, Math.abs(a - b))}
                />
              </g>
            )
          })}
        </svg>
        <footer>
          TradingView Lightweight Charts™ &nbsp;{' '}
          <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
            Copyright (с) 2025 TradingView, Inc. https://www.tradingview.com/
          </a>{' '}
          · <a href="/charts-license.txt">License</a>
        </footer>
      </section>
      <article>
        <form
          className="stack"
          onSubmit={
            reset
              ? async (e) => {
                  e.preventDefault()
                  try {
                    await api('/reset', 'POST', Object.fromEntries(new FormData(e.currentTarget)))
                    toggle(false)
                    setError('Password changed. Sign in below.')
                  } catch (e) {
                    setError(String(e))
                  }
                }
              : submit
          }
        >
          <small>{brand.name}</small>
          <h2>{reset ? 'Reset password' : 'Sign in'}</h2>
          <p>
            {reset
              ? 'Use the single-use code from your administrator.'
              : 'Use your institute account to access your classroom.'}
          </p>
          {reset ? (
            <label>
              Reset code
              <input required name="token" />
            </label>
          ) : (
            <label>
              Email address
              <div className="field">
                <Mail />
                <input autoComplete="username" placeholder="you@institute.edu" {...register('email')} />
              </div>
            </label>
          )}
          <label>
            {reset ? 'New password' : 'Password'}
            <div className="field">
              <LockKeyhole />
              <input
                type={visible ? 'text' : 'password'}
                placeholder="Enter password"
                autoComplete={reset ? 'new-password' : 'current-password'}
                {...register('password')}
              />
              <button type="button" aria-label="Show password" onClick={() => show(!visible)}>
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {(error || errors.email || errors.password) && (
            <p role="alert">{errors.email?.message || errors.password?.message || error}</p>
          )}
          <button className="primary" disabled={isSubmitting}>
            {reset ? 'Reset password' : isSubmitting ? 'Signing in…' : 'Sign in'}
            <ArrowRight />
          </button>
          <button
            type="button"
            onClick={() => {
              toggle(!reset)
              setError('')
            }}
          >
            {reset ? 'Back to sign in' : 'Have a reset code?'}
          </button>
          <p>{brand.contact}</p>
        </form>
      </article>
    </main>
  )
}
