import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Alert } from '../../components/ui.jsx';
import { isValidPhone, todayISO, friendlyError } from '../../lib/helpers.js';

export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  const p = profile?.patient || {};
  const [form, setForm] = useState({
    full_name: p.full_name || '',
    gender: p.gender || '',
    date_of_birth: p.date_of_birth || '',
    phone: p.phone || '',
    address: p.address || '',
  });
  const [msg, setMsg] = useState({ type: '', text: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    if (form.full_name.trim().length < 2) return setMsg({ type: 'error', text: 'Name is too short.' });
    if (!isValidPhone(form.phone)) return setMsg({ type: 'error', text: 'Phone number is not valid.' });
    const { error } = await supabase
      .from('patients')
      .update({
        full_name: form.full_name.trim(),
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
      })
      .eq('patient_id', p.patient_id);
    if (error) return setMsg({ type: 'error', text: friendlyError(error) });
    setMsg({ type: 'success', text: 'Profile saved.' });
    refreshProfile();
  };

  return (
    <>
      <PageHeader title="My profile" subtitle={profile?.user?.email} />
      <form className="card narrow-form" onSubmit={save}>
        <Alert type={msg.type}>{msg.text}</Alert>
        <div className="grid-2">
          <label className="span-2">Full name
            <input value={form.full_name} onChange={set('full_name')} required />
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
            <input value={form.phone} onChange={set('phone')} />
          </label>
          <label>Address
            <input value={form.address} onChange={set('address')} />
          </label>
        </div>
        <button className="btn btn-primary">Save changes</button>
      </form>
    </>
  );
}
