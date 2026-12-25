import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  LayoutDashboard, CalendarRange, Image, ListChecks, Users, Trophy, SlidersHorizontal,
  ShieldAlert, LogOut, Activity,
} from 'lucide-react';
import Logo from './Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { API_ORIGIN } from '../api/client';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/events', label: 'Event Management', icon: CalendarRange },
  { to: '/admin/questions/output', label: 'Output Questions', icon: Image },
  { to: '/admin/questions/quiz', label: 'Quiz Questions', icon: ListChecks },
  { to: '/admin/participants', label: 'Participants', icon: Users },
  { to: '/admin/results', label: 'Results', icon: Trophy },
  { to: '/admin/controls', label: 'Controls & Live', icon: SlidersHorizontal },
  { to: '/admin/violations', label: 'Violations', icon: ShieldAlert },
];

export default function AdminLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [feed, setFeed] = useState([]);

  useEffect(() => {
    const token = localStorage.getItem('cc_token');
    const socket = io(API_ORIGIN, { query: { token }, transports: ['websocket', 'polling'] });
    const push = (msg) => setFeed((f) => [msg, ...f].slice(0, 6));
    socket.on('attempt:started', (d) => push(`▶ ${d.participant} started ${d.event === 'OUTPUT' ? 'Guess the Output' : 'Quiz'}`));
    socket.on('attempt:submitted', (d) => push(`✔ ${d.participant} submitted — score ${d.score}/${d.total * 10}`));
    socket.on('attempt:paused', () => push('⏸ Assessment paused'));
    socket.on('attempt:resumed', () => push('▶ Assessment resumed'));
    socket.on('attempt:ended', () => push('⏹ Assessment ended'));
    socket.on('violation', (d) => push(`⚠ ${d.participant}: ${d.type.replace(/_/g, ' ')}`));
    return () => socket.disconnect();
  }, []);

  const navItems = useMemo(
    () =>
      NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
              isActive
                ? 'bg-gradient-to-r from-violet-600/30 to-blue-600/20 border border-violet-500/40 text-white'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-100 border border-transparent'
            }`
          }
        >
          <Icon size={17} />
          {label}
        </NavLink>
      )),
    []
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="border-b border-white/10 bg-panel/70 backdrop-blur lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-5">
          <Logo />
        </div>
        <nav className="flex flex-row gap-1 overflow-x-auto px-3 pb-4 lg:flex-col lg:overflow-visible">
          {navItems}
        </nav>
        <div className="hidden px-5 pb-6 lg:block">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Activity size={13} className="text-violet-300" /> Live activity
            </div>
            <ul className="space-y-1.5">
              {feed.length === 0 && <li className="text-[11px] text-slate-500">Waiting for events…</li>}
              {feed.map((f, i) => (
                <li key={i} className="truncate text-[11px] text-slate-400" title={f}>{f}</li>
              ))}
            </ul>
          </div>
          <button
            className="cc-btn-ghost mt-4 w-full"
            onClick={() => {
              logout();
              navigate('/admin/login');
            }}
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </aside>

      <main className="p-5 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
