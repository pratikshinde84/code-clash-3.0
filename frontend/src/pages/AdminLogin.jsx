import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, ArrowLeft } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/client';

export default function AdminLogin() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { loginAdmin, role } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (role === 'ADMIN') navigate('/admin', { replace: true });
  }, [role, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginAdmin(password);
      navigate('/admin');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size="lg" />
        </div>
        <div className="cc-card p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-600/20">
              <Lock className="text-blue-300" />
            </div>
            <h1 className="text-2xl font-bold">Admin Access</h1>
            <p className="mt-1 text-sm text-slate-400">Restricted area. Credentials are verified on the server.</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="cc-label">Admin Password</label>
              <input
                type="password"
                className="cc-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
            </div>
            {error && <p className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-300">{error}</p>}
            <button className="cc-btn-primary w-full" disabled={busy || !password}>
              {busy ? 'Verifying...' : 'Enter Dashboard'}
            </button>
          </form>
          <div className="mt-6 border-t border-white/10 pt-4 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-violet-300 transition">
              <ArrowLeft size={15} /> Participant login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
