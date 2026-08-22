'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { ArrowRight, AlertCircle } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/dashboard';
  const { login, loginAsDemo } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.success) router.push(redirectTo);
    else setError(res.error || 'Invalid credentials');
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    const ok = await loginAsDemo();
    setDemoLoading(false);
    if (ok) router.push(redirectTo);
    else setError('Demo login unavailable — try manual sign-in.');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await apiFetch('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: forgotEmail }) }); } catch {}
    setForgotSent(true);
  };

  return (
    <div
      className="min-h-screen flex"
      style={{ background: 'var(--deep-forest)' }}
    >
      {/* Left panel — brand */}
      <div
        className="hidden lg:flex flex-col justify-between p-16 w-1/2 relative overflow-hidden"
        style={{ background: 'var(--forest-mid)' }}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'url(https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1200&q=60)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="relative">
          <Link href="/" className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>
            GlobeTrotter
          </Link>
        </div>
        <div className="relative space-y-4">
          <h2 className="font-display text-5xl font-bold leading-tight" style={{ color: '#F5F1E8' }}>
            Every great trip
            <br />
            <em style={{ fontStyle: 'italic', color: '#D8C8AA' }}>starts somewhere.</em>
          </h2>
          <p style={{ color: 'rgba(216,200,170,0.65)' }}>
            Sign in to access your travel workspaces and continue building your next adventure.
          </p>
        </div>
        <p className="relative text-xs" style={{ color: 'rgba(216,200,170,0.35)' }}>© 2026 GlobeTrotter</p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          {/* Mobile logo */}
          <Link href="/" className="font-display text-2xl font-bold lg:hidden block" style={{ color: '#F5F1E8' }}>
            GlobeTrotter
          </Link>

          <div>
            <h1 className="font-display text-4xl font-bold mb-2" style={{ color: '#F5F1E8' }}>
              Welcome back.
            </h1>
            <p className="text-sm" style={{ color: 'rgba(216,200,170,0.6)' }}>
              Sign in to your account to continue.
            </p>
          </div>

          {/* Demo shortcut */}
          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading}
            className="w-full py-3 rounded-xl text-sm font-semibold transition-all border"
            style={{
              background: 'rgba(216,200,170,0.07)',
              color: '#D8C8AA',
              borderColor: 'rgba(216,200,170,0.2)',
            }}
          >
            {demoLoading ? 'Signing in…' : '✦ Continue as Demo — Alex Morgan'}
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px" style={{ background: 'rgba(216,200,170,0.12)' }} />
            <span className="text-xs" style={{ color: 'rgba(216,200,170,0.35)' }}>or</span>
            <div className="flex-1 h-px" style={{ background: 'rgba(216,200,170,0.12)' }} />
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl text-sm" style={{ background: 'rgba(184,107,75,0.12)', border: '1px solid rgba(184,107,75,0.3)', color: '#D8A87A' }}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(216,200,170,0.5)' }}>
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{
                  background: 'rgba(245,241,232,0.06)',
                  border: '1px solid rgba(216,200,170,0.18)',
                  color: '#F5F1E8',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.5)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.18)')}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(216,200,170,0.5)' }}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs"
                  style={{ color: 'rgba(216,200,170,0.45)' }}
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{
                  background: 'rgba(245,241,232,0.06)',
                  border: '1px solid rgba(216,200,170,0.18)',
                  color: '#F5F1E8',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.5)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.18)')}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
              style={{ background: 'var(--terracotta)', color: '#F5F1E8', opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Signing in…' : 'Sign In'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-sm text-center" style={{ color: 'rgba(216,200,170,0.4)' }}>
            No account?{' '}
            <Link href="/signup" className="font-semibold underline" style={{ color: '#D8C8AA' }}>
              Create one free
            </Link>
          </p>
        </div>
      </div>

      {/* Forgot password modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(16,38,31,0.8)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-sm rounded-3xl p-8 space-y-5 shadow-2xl" style={{ background: '#1C3D2E', border: '1px solid rgba(216,200,170,0.15)' }}>
            <h3 className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>Reset password</h3>
            {forgotSent ? (
              <p className="text-sm" style={{ color: '#D8C8AA' }}>
                If an account exists for that email, instructions have been queued.
              </p>
            ) : (
              <form onSubmit={handleForgot} className="space-y-4">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                  style={{ background: 'rgba(245,241,232,0.06)', border: '1px solid rgba(216,200,170,0.18)', color: '#F5F1E8' }}
                />
                <button type="submit" className="w-full py-3 rounded-xl font-semibold text-sm" style={{ background: 'var(--terracotta)', color: '#F5F1E8' }}>
                  Send Reset
                </button>
              </form>
            )}
            <button onClick={() => { setForgotOpen(false); setForgotSent(false); }} className="text-xs" style={{ color: 'rgba(216,200,170,0.4)' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--deep-forest)' }} />}>
      <LoginForm />
    </Suspense>
  );
}
