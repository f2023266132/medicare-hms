import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Modal, Empty, StatusBadge } from '../../components/ui.jsx';
import { friendlyError, formatDate, formatTime, isValidPhone, todayISO } from '../../lib/helpers.js';

export default function ManagePatients() {
  const [patients, setPatients] = useState([]);
  const [q, setQ] = useState('');
  const [gender, setGender] = useState('');
  const [editing, setEditing] = useState(null);
  const [history, setHistory] = useState(null); // { patient, appts }
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    supabase.from('patients').select('*, users(email, created_at)').order('patient_id', { ascending: false })
      .then(({ data, error }) => { if (error) setError(friendlyError(error)); setPatients(data || []); });
  }, []);
  useEffect(load, [load]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return patients
      .filter((p) => !gender || p.gender === gender)
      .filter((p) => !t || [p.full_name, p.phone, p.users?.email, p.address, String(p.patient_id)]
        .some((v) => (v || '').toLowerCase().includes(t)));
  }, [patients, q, gender]);

  const save = async () => {
    setFormError('');
    if ((editing.full_name || '').trim().length < 2) return setFormError('Name is required.');
    if (!isValidPhone(editing.phone)) return setFormError('Phone number is not valid.');
    const { error } = await supabase.from('patients').update({
      full_name: editing.full_name.trim(),
      gender: editing.gender || null,
      date_of_birth: editing.date_of_birth || null,
      phone: editing.phone?.trim() || null,
      address: editing.address?.trim() || null,
    }).eq('patient_id', editing.patient_id);
    if (error) return setFormError(friendlyError(error));
    setEditing(null);
    load();
  };

  const remove = async (p) => {
    if (!confirm(`Delete patient ${p.full_name}? This also deletes their appointments, prescriptions and payments.`)) return;
    const { error } = await supabase.from('patients').delete().eq('patient_id', p.patient_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const showHistory = async (p) => {
    const { data } = await supabase.from('v_appointment_details').select('*').eq('patient_id', p.patient_id)
      .order('appointment_date', { ascending: false });
    setHistory({ patient: p, appts: data || [] });
  };

  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Patients" subtitle="New patients appear here automatically when they register on the site." />
      <Alert>{error}</Alert>
      <div className="card filters">
        <input placeholder="Search name, email, phone, address, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">All genders</option><option>Male</option><option>Female</option><option>Other</option>
        </select>
      </div>
      {filtered.length === 0 ? <Empty>No patients found.</Empty> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Gender</th><th>Date of birth</th><th>Phone</th><th>Address</th><th></th></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.patient_id}>
                  <td>{p.patient_id}</td>
                  <td><strong>{p.full_name}</strong></td>
                  <td>{p.users?.email}</td>
                  <td>{p.gender || '—'}</td>
                  <td>{p.date_of_birth ? formatDate(p.date_of_birth) : '—'}</td>
                  <td>{p.phone || '—'}</td>
                  <td className="clip">{p.address || '—'}</td>
                  <td className="actions">
                    <button className="btn btn-sm btn-light" onClick={() => showHistory(p)}>History</button>
                    <button className="btn btn-sm btn-light" onClick={() => { setFormError(''); setEditing({ ...p }); }}>Edit</button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(p)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title="Edit patient" onClose={() => setEditing(null)} wide>
          <Alert>{formError}</Alert>
          <div className="grid-2">
            <label className="span-2">Full name<input value={editing.full_name} onChange={set('full_name')} /></label>
            <label>Gender
              <select value={editing.gender || ''} onChange={set('gender')}>
                <option value="">Select…</option><option>Male</option><option>Female</option><option>Other</option>
              </select>
            </label>
            <label>Date of birth<input type="date" max={todayISO()} value={editing.date_of_birth || ''} onChange={set('date_of_birth')} /></label>
            <label>Phone<input value={editing.phone || ''} onChange={set('phone')} /></label>
            <label>Address<input value={editing.address || ''} onChange={set('address')} /></label>
          </div>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save}>Save</button>
          </div>
        </Modal>
      )}

      {history && (
        <Modal title={`${history.patient.full_name} — appointment history`} onClose={() => setHistory(null)} wide>
          {history.appts.length === 0 ? <p className="muted">No appointments.</p> : (
            <ul className="list">
              {history.appts.map((a) => (
                <li key={a.appointment_id}>
                  <div>
                    {formatDate(a.appointment_date)} {formatTime(a.appointment_time)} · {a.doctor_name}
                    <div className="muted small">{a.department_name} · {a.reason || 'No reason'}</div>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
