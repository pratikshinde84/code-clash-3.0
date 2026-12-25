import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import Dashboard from './pages/Dashboard.jsx';
import EventGate from './pages/EventGate.jsx';
import Assessment from './pages/Assessment.jsx';
import Submitted from './pages/Submitted.jsx';
import AdminLayout from './components/AdminLayout.jsx';
import AdminOverview from './pages/admin/Overview.jsx';
import AdminEvents from './pages/admin/EventManagement.jsx';
import AdminOutputQuestions from './pages/admin/OutputQuestions.jsx';
import AdminQuizQuestions from './pages/admin/QuizQuestions.jsx';
import AdminParticipants from './pages/admin/Participants.jsx';
import AdminResults from './pages/admin/Results.jsx';
import AdminControls from './pages/admin/Controls.jsx';
import AdminViolations from './pages/admin/Violations.jsx';

function ParticipantShell({ children }) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

export default function App() {
  const { role } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<Navigate to={role === 'ADMIN' ? '/admin' : role ? '/dashboard' : '/login'} replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin/login" element={<AdminLogin />} />

      {/* participant routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute role="PARTICIPANT">
            <ParticipantShell>
              <Dashboard />
            </ParticipantShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/event/output"
        element={
          <ProtectedRoute role="PARTICIPANT">
            <ParticipantShell>
              <EventGate />
            </ParticipantShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/assessment/:attemptId"
        element={
          <ProtectedRoute role="PARTICIPANT">
            <Assessment />
          </ProtectedRoute>
        }
      />
      <Route
        path="/submitted"
        element={
          <ProtectedRoute role="PARTICIPANT">
            <ParticipantShell>
              <Submitted />
            </ParticipantShell>
          </ProtectedRoute>
        }
      />

      {/* admin routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="ADMIN" admin>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="events" element={<AdminEvents />} />
        <Route path="questions/output" element={<AdminOutputQuestions />} />
        <Route path="questions/quiz" element={<AdminQuizQuestions />} />
        <Route path="participants" element={<AdminParticipants />} />
        <Route path="results" element={<AdminResults />} />
        <Route path="controls" element={<AdminControls />} />
        <Route path="violations" element={<AdminViolations />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
