import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Logo from './Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-night/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <button onClick={() => navigate('/dashboard')} className="cursor-pointer">
          <Logo />
        </button>
        <div className="flex items-center gap-4">
          {user && (
            <div className="hidden sm:block text-right">
              <div className="text-sm font-semibold text-slate-100">{user.name}</div>
              <div className="text-xs text-violet-300">{user.participantId}</div>
            </div>
          )}
          <button
            className="cc-btn-ghost !px-3 !py-2"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </div>
    </header>
  );
}
