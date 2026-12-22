import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Modal, Empty } from '../../components/ui.jsx';
import { friendlyError, formatMoney, isValidPhone } from '../../lib/helpers.js';

const blank = { email: '', full_name: '', phone: '', department_id: '', specialization_id: '', supervisor_id: '', consultation_fee: 1000 };

export default function ManageDoctors() {
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    supabase.from('v_doctor_directory').select('*').order('full_name').then(({ data }) => setDoctors(data || []));
    supabase.from('departments').select('*').order('department_name').then(({ data }) => setDepartments(data || []));
    supabase.from('specializations').select('*').order('specialization_name').then(({ data }) => setSpecializations(data || []));
  }, []);
  useEffect(load, [load]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return doctors
      .filter((d) => !dept || d.department_id === Number(dept))
      .filter((d) => !t || [d.full_name, d.specialization_name, d.phone].some((v) => (v || '').toLowerCase().includes(t)));
  }, [doctors, q, dept]);

  const save = async () => {
    setFormError('');
    const f = editing;
    if (!f.full_name?.trim()) return setFormError('Full name is required.');
    if (!f.department_id || !f.specialization_id) return setFormError('Choose a department and a specialization.');
    if (!isValidPhone(f.phone)) return setFormError('Phone number is not valid.');
    if (!(Number(f.consultation_fee) > 0)) return setFormError('Fee must be more than 0.');

    const payload = {
      full_name: f.full_name.trim(),
      phone: f.phone?.trim() || null,
      department_id: Number(f.department_id),
      specialization_id: Number(f.specialization_id),
      consultation_fee: Number(f.consultation_fee),
      supervisor_id: f.supervisor_id ? Number(f.supervisor_id) : null,
    };

    let res;
    if (f.doctor_id) {
      res = await supabase.from('doctors').update(payload).eq('doctor_id', f.doctor_id);
    } else {
      // New doctor: link to an account that already registered on the site
      const { data: user, error: uErr } = await supabase
        .from('users').select('user_id, role').eq('email', f.email.trim().toLowerCase()).maybeSingle();
      if (uErr) return setFormError(friendlyError(uErr));
      if (!user) return setFormError('No account with that email. Ask the doctor to register on the site first.');
      if (user.role !== 'patient') return setFormError(`That account is already a ${user.role}.`);
      res = await supabase.from('doctors').insert({ ...payload, user_id: user.user_id });
    }
    if (res.error) return setFormError(friendlyError(res.error));
    setEditing(null);
    load();
  };

  const remove = async (d) => {
    if (!confirm(`Remove ${d.full_name} as a doctor? Their appointments and prescriptions will also be deleted.`)) return;
    const { error } = await supabase.from('doctors').delete().eq('doctor_id', d.doctor_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Doctors" subtitle="Doctor profiles and reporting lines (view v_doctor_directory uses a SELF JOIN).">
        <button className="btn btn-primary" onClick={() => { setFormError(''); setEditing({ ...blank }); }}>+ Add doctor</button>
      </PageHeader>
      <Alert>{error}</Alert>
      <div className="card filters">
        <input placeholder="Search name, specialization, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? <Empty>No doctors found.</Empty> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Department</th><th>Specialization</th><th>Reports to</th><th>Phone</th><th>Fee</th><th></th></tr></thead>
            <tbody>
              {filtered.map((d) => (
                <tr key={d.doctor_id}>
                  <td>{d.doctor_id}</td>
                  <td><strong>{d.full_name}</strong></td>
                  <td>{d.department_name}</td>
                  <td>{d.specialization_name}</td>
                  <td>{d.supervisor_name}</td>
                  <td>{d.phone || '—'}</td>
                  <td>{formatMoney(d.consultation_fee)}</td>
                  <td className="actions">
                    <button className="btn btn-sm btn-light" onClick={() => { setFormError(''); setEditing({ ...d }); }}>Edit</button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(d)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={editing.doctor_id ? 'Edit doctor' : 'Add doctor'} onClose={() => setEditing(null)} wide>
          <Alert>{formError}</Alert>
          {!editing.doctor_id && (
            <p className="muted small">
              The doctor first registers on this website with their own email and password. Enter that email here to turn the account into a doctor account.
            </p>
          )}
          <div className="grid-2">
            {!editing.doctor_id && (
              <label className="span-2">Doctor's registered email
                <input type="email" value={editing.email} onChange={set('email')} />
              </label>
            )}
            <label className="span-2">Full name (as shown to patients)
              <input value={editing.full_name} onChange={set('full_name')} placeholder="Dr. Ayesha Khan" />
            </label>
            <label>Department
              <select value={editing.department_id} onChange={set('department_id')}>
                <option value="">Select…</option>
                {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}
              </select>
            </label>
            <label>Specialization
              <select value={editing.specialization_id} onChange={set('specialization_id')}>
                <option value="">Select…</option>
                {specializations.map((s) => <option key={s.specialization_id} value={s.specialization_id}>{s.specialization_name}</option>)}
              </select>
            </label>
            <label className="span-2">Reports to (supervising doctor)
              <select value={editing.supervisor_id || ''} onChange={set('supervisor_id')}>
                <option value="">— None (head of unit) —</option>
                {doctors.filter((d) => d.doctor_id !== editing.doctor_id).map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} · {d.department_name}</option>
                ))}
              </select>
            </label>
            <label>Phone
              <input value={editing.phone || ''} onChange={set('phone')} />
            </label>
            <label>Consultation fee (Rs.)
              <input type="number" min="1" value={editing.consultation_fee} onChange={set('consultation_fee')} />
            </label>
          </div>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save}>Save doctor</button>
          </div>
        </Modal>
      )}
    </>
  );
}
