
import { useState } from 'react'
import axios from 'axios'
import { ArrowRight, Bot, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { loginAdmin } from '../services/api'

export function Login() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async (
  e: Parameters<NonNullable<React.ComponentProps<'form'>['onSubmit']>>[0]
) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await loginAdmin(email.trim(), password)
      navigate('/', { replace: true })
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          'Unable to login. Please check your credentials.'
        )
      } else {
        setError('Something went wrong. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-hero">
        <div className="hero-nav">
          <div className="brand">
            <div className="brand-mark">
              <Bot size={21} />
            </div>
            <div>
              <b>EcoSort</b>
              <span>Municipal console</span>
            </div>
          </div>

          <span className="secure-label">
            <ShieldCheck size={15} /> SECURE ADMIN ACCESS
          </span>
        </div>

        <div className="hero-copy">
          <p className="eyebrow">SMART CITY WASTE MANAGEMENT</p>
          <h1>
            Run cleaner cities<br />
            <em>with clarity.</em>
          </h1>
          <p>Explore the EcoSort municipal operations portal.</p>
        </div>

        <div className="hero-visual">
          <div className="orbit orbit-1" />
          <div className="orbit orbit-2" />
          <div className="map-node n-1" />
          <div className="map-node n-2" />
          <div className="map-node n-3" />
          <span>MUNICIPAL NETWORK</span>
        </div>
      </section>

      <section className="login-form-wrap">
        <form className="login-form" onSubmit={handleLogin}>
          <div>
            <p className="eyebrow">WELCOME BACK</p>
            <h2>Admin Login</h2>
            <p>Sign in to access the EcoSort municipal dashboard.</p>
          </div>

          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            type="email"
            placeholder="Enter admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          {error && (
            <p role="alert" style={{ color: '#ef4444' }}>
              {error}
            </p>
          )}

          <button
            className="primary-button full-width login-button"
            type="submit"
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
            {!loading && <ArrowRight size={17} />}
          </button>

          <div className="credential-note">
            <ShieldCheck size={16} />
            <span>Authorized municipal administrators only.</span>
          </div>
        </form>
      </section>
    </main>
  )
}
