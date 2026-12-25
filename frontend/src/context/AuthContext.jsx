import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('cc_token');
    const stored = localStorage.getItem('cc_user');
    if (token && stored) {
      try {
        const parsed = JSON.parse(stored);
        setUser(parsed);
        setRole(parsed.role || 'PARTICIPANT');
      } catch {
        localStorage.removeItem('cc_user');
      }
    }
  }, []);

  async function loginParticipant(name) {
    const { data } = await api.post('/auth/participant', { name });
    localStorage.setItem('cc_token', data.token);
    localStorage.setItem('cc_user', JSON.stringify({ ...data.user, role: 'PARTICIPANT' }));
    setUser({ ...data.user, role: 'PARTICIPANT' });
    setRole('PARTICIPANT');
    return data.user;
  }

  async function loginAdmin(password) {
    const { data } = await api.post('/auth/admin', { password });
    localStorage.setItem('cc_token', data.token);
    localStorage.setItem('cc_user', JSON.stringify({ role: 'ADMIN', name: 'Administrator' }));
    setUser({ role: 'ADMIN', name: 'Administrator' });
    setRole('ADMIN');
    return true;
  }

  function logout() {
    localStorage.removeItem('cc_token');
    localStorage.removeItem('cc_user');
    setUser(null);
    setRole(null);
  }

  const value = useMemo(
    () => ({ user, role, loginParticipant, loginAdmin, logout }),
    [user, role]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
