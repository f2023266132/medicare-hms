import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui.jsx';

export default function Login() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setError(error.message === 'Email not confirmed'
        ? 'Please confirm your email first (check your inbox), then log in.'
        : error.message);
      return;
    }
    navigate('/');
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand big"><span className="brand-icon">+</span> MediCare</div>
        <p>Hospital Management System — patients, doctors, appointments, prescriptions and payments in one place.</p>
      </div>
      <form className="card auth-card" onSubmit={submit}>
        <h2>Log in to MediCare</h2>
        <Alert>{error}</Alert>
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <button className="btn btn-primary full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="muted center">New patient? <Link to="/register">Create an account</Link></p>
      </form>
    </div>
  );
}
