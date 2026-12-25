import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ role, admin = false, children }) {
  const { role: current } = useAuth();
  if (!current) {
    return <Navigate to={admin ? '/admin/login' : '/login'} replace />;
  }
  if (role && current !== role) {
    return <Navigate to={current === 'ADMIN' ? '/admin' : '/dashboard'} replace />;
  }
  return children;
}
