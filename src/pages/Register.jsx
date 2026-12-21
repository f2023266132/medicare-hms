import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui.jsx';
import { isValidEmail, isValidPhone, todayISO } from '../lib/helpers.js';

export default function Register() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '', email: '', password: '', confirm: '',
    gender: '', date_of_birth: '', phone: '', address: '',
  });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    if (form.full_name.trim().length < 2) return 'Please enter your full name.';
    if (!isValidEmail(form.email)) return 'Please enter a valid email address.';
    if (form.password.length < 6) return 'Password must be at least 6 characters.';
    if (form.password !== form.confirm) return 'Passwords do not match.';
    if (!isValidPhone(form.phone)) return 'Phone number must be 7–20 digits (may include + or -).';
    if (form.date_of_birth && form.date_of_birth > todayISO()) return 'Date of birth cannot be in the future.';
    return '';
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const v = validate();
    if (v) return setError(v);

    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        // The database trigger reads these to create the patient profile
        data: {
          full_name: form.full_name.trim(),
          gender: form.gender,
          date_of_birth: form.date_of_birth,
          phone: form.phone.trim(),
          address: form.address.trim(),
        },
        emailRedirectTo: window.location.origin,
      },
    });
    setBusy(false);

    if (error) return setError(error.message);
    if (data.session) {
      navigate('/');
    } else {
      setInfo('Account created! Check your email and click the confirmation link, then log in.');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand big"><span className="brand-icon">+</span> MediCare</div>
        <p>Create your patient account to book appointments, see prescriptions and track payments.</p>
      </div>
      <form className="card auth-card wide" onSubmit={submit}>
        <h2>Patient registration</h2>
        <Alert>{error}</Alert>
        <Alert type="success">{info}</Alert>
        <div className="grid-2">
          <label className="span-2">Full name *
            <input value={form.full_name} onChange={set('full_name')} required />
          </label>
          <label className="span-2">Email *
            <input type="email" value={form.email} onChange={set('email')} required />
          </label>
          <label>Password *
            <input type="password" value={form.password} onChange={set('password')} required autoComplete="new-password" />
          </label>
          <label>Confirm password *
            <input type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
          </label>
          <label>Gender
            <select value={form.gender} onChange={set('gender')}>
              <option value="">Select…</option>
              <option>Male</option><option>Female</option><option>Other</option>
            </select>
          </label>
          <label>Date of birth
            <input type="date" value={form.date_of_birth} max={todayISO()} onChange={set('date_of_birth')} />
          </label>
          <label>Phone
            <input value={form.phone} onChange={set('phone')} placeholder="0300-1234567" />
          </label>
          <label>Address
            <input value={form.address} onChange={set('address')} />
          </label>
        </div>
        <button className="btn btn-primary full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="muted center">Already registered? <Link to="/login">Log in</Link></p>
        <p className="muted small center">Doctor and admin accounts are also created here, then upgraded by an administrator.</p>
      </form>
    </div>
  );
}
