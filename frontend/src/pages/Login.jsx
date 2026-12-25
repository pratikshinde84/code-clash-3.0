import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { User, ShieldCheck, Terminal } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { errorMessage } from '../api/client';

export default function Login() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { loginParticipant, role } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (role === 'PARTICIPANT') navigate('/dashboard', { replace: true });
    if (role === 'ADMIN') navigate('/admin', { replace: true });
  }, [role, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.get('/events'); // backend reachability check
      const user = await loginParticipant(name.trim());
      navigate('/dashboard', { state: { user } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo size="lg" />
        </div>
        <div className="cc-card p-8 animate-[fadeIn_.4s_ease]">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
              <Terminal className="text-violet-300" />
            </div>
            <h1 className="text-2xl font-bold">Participant Login</h1>
            <p className="mt-1 text-sm text-slate-400">Enter your name to join Code Clash and receive your unique participant ID.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="cc-label">Full Name</label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-3.5 text-slate-500" />
                <input
                  className="cc-input pl-10"
                  placeholder="e.g. Aarav Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  autoFocus
                  required
                />
              </div>
            </div>
            {error && <p className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-300">{error}</p>}
            <button className="cc-btn-primary w-full" disabled={busy || name.trim().length < 2}>
              {busy ? 'Joining...' : 'Join the Clash'}
            </button>
          </form>

          <div className="mt-6 border-t border-white/10 pt-4 text-center">
            <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-violet-300 transition">
              <ShieldCheck size={15} /> Admin login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
