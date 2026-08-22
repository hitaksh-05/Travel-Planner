'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';

function SignupForm() {
  const router = useRouter();
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordStrength = password.length === 0 ? null : password.length < 8 ? 'weak' : password.length < 12 ? 'fair' : 'strong';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError('Passwords do not match'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    setLoading(true);
    const res = await register(name, email, password, confirm);
    setLoading(false);
    if (res.success) router.push('/dashboard');
    else setError(res.error || 'Registration failed');
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--deep-forest)' }}>
      {/* Left panel */}
      <div
        className="hidden lg:flex flex-col justify-between p-16 w-1/2 relative overflow-hidden"
        style={{ background: 'var(--forest-mid)' }}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'url(https://images.unsplash.com/photo-1518684079-3c830dcef090?auto=format&fit=crop&w=1200&q=60)',
            backgroundSize: 'cover', backgroundPosition: 'center',
          }}
        />
        <div className="relative">
          <Link href="/" className="font-display text-2xl font-bold" style={{ color: '#F5F1E8' }}>GlobeTrotter</Link>
        </div>
        <div className="relative space-y-4">
          <h2 className="font-display text-5xl font-bold leading-tight" style={{ color: '#F5F1E8' }}>
            Your journey
            <br />
            <em style={{ fontStyle: 'italic', color: '#D8C8AA' }}>begins today.</em>
          </h2>
          <p style={{ color: 'rgba(216,200,170,0.65)' }}>
            Create a free account and start building multi-city itineraries in minutes.
          </p>
          <ul className="space-y-2 pt-4">
            {['Multi-city stop chains', 'Real-time budget tracking', 'Day-by-day itinerary builder', 'Public trip sharing'].map(f => (
              <li key={f} className="flex items-center gap-2 text-sm" style={{ color: 'rgba(216,200,170,0.65)' }}>
                <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--terracotta)' }} />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs" style={{ color: 'rgba(216,200,170,0.35)' }}>© 2026 GlobeTrotter</p>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <Link href="/" className="font-display text-2xl font-bold lg:hidden block" style={{ color: '#F5F1E8' }}>GlobeTrotter</Link>

          <div>
            <h1 className="font-display text-4xl font-bold mb-2" style={{ color: '#F5F1E8' }}>Create account.</h1>
            <p className="text-sm" style={{ color: 'rgba(216,200,170,0.6)' }}>Free forever on the core plan.</p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl text-sm" style={{ background: 'rgba(184,107,75,0.12)', border: '1px solid rgba(184,107,75,0.3)', color: '#D8A87A' }}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {[
              { label: 'Full Name', value: name, setter: setName, type: 'text', placeholder: 'Alex Morgan' },
              { label: 'Email', value: email, setter: setEmail, type: 'email', placeholder: 'you@example.com' },
            ].map(({ label, value, setter, type, placeholder }) => (
              <div key={label} className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(216,200,170,0.5)' }}>{label}</label>
                <input
                  type={type}
                  required
                  value={value}
                  onChange={e => setter(e.target.value)}
                  placeholder={placeholder}
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                  style={{ background: 'rgba(245,241,232,0.06)', border: '1px solid rgba(216,200,170,0.18)', color: '#F5F1E8' }}
                  onFocus={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.5)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.18)')}
                />
              </div>
            ))}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(216,200,170,0.5)' }}>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Min. 8 characters"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{ background: 'rgba(245,241,232,0.06)', border: '1px solid rgba(216,200,170,0.18)', color: '#F5F1E8' }}
                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.5)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.18)')}
              />
              {passwordStrength && (
                <div className="flex items-center gap-2 mt-1">
                  {['weak','fair','strong'].map((s, i) => (
                    <div key={s} className="flex-1 h-1 rounded-full transition-all" style={{
                      background: i < (['weak','fair','strong'].indexOf(passwordStrength) + 1)
                        ? (passwordStrength === 'weak' ? '#B86B4B' : passwordStrength === 'fair' ? '#D8A87A' : '#2A5040')
                        : 'rgba(216,200,170,0.15)'
                    }} />
                  ))}
                  <span className="text-xs capitalize" style={{ color: 'rgba(216,200,170,0.4)' }}>{passwordStrength}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(216,200,170,0.5)' }}>Confirm Password</label>
              <input
                type="password"
                required
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{
                  background: 'rgba(245,241,232,0.06)',
                  border: `1px solid ${confirm && confirm !== password ? 'rgba(184,107,75,0.5)' : 'rgba(216,200,170,0.18)'}`,
                  color: '#F5F1E8',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(216,200,170,0.5)')}
                onBlur={e => (e.currentTarget.style.borderColor = confirm && confirm !== password ? 'rgba(184,107,75,0.5)' : 'rgba(216,200,170,0.18)')}
              />
              {confirm && confirm !== password && (
                <p className="text-xs" style={{ color: '#D8A87A' }}>Passwords do not match</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
              style={{ background: 'var(--terracotta)', color: '#F5F1E8', opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Creating account…' : 'Create Account'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-sm text-center" style={{ color: 'rgba(216,200,170,0.4)' }}>
            Already have an account?{' '}
            <Link href="/login" className="font-semibold underline" style={{ color: '#D8C8AA' }}>Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: 'var(--deep-forest)' }} />}>
      <SignupForm />
    </Suspense>
  );
}
