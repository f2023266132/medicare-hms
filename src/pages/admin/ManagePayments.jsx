import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Modal, StatCard } from '../../components/ui.jsx';
import PaymentsTable from '../../components/PaymentsTable.jsx';
import { friendlyError, formatMoney, todayISO } from '../../lib/helpers.js';

export default function ManagePayments() {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [patients, setPatients] = useState([]);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    supabase.from('v_payment_details').select('*').order('payment_id', { ascending: false }).then(({ data }) => setRows(data || []));
  }, []);
  useEffect(load, [load]);

  const openNew = async () => {
    const { data } = await supabase.from('patients').select('patient_id, full_name').order('full_name');
    setPatients(data || []);
    setFormError('');
    setEditing({ patient_id: '', amount: '', payment_method: 'Cash', payment_status: 'Paid', payment_date: todayISO(), description: '' });
  };

  const save = async () => {
    setFormError('');
    const f = editing;
    if (!f.payment_id && !f.patient_id) return setFormError('Choose a patient.');
    if (!(Number(f.amount) > 0)) return setFormError('Amount must be more than 0.');
    if (f.payment_status === 'Paid' && !f.payment_method) return setFormError('Choose a payment method for a paid payment.');
    const payload = {
      amount: Number(f.amount),
      payment_method: f.payment_method || null,
      payment_status: f.payment_status,
      payment_date: f.payment_date || todayISO(),
      description: f.description?.trim() || null,
    };
    const res = f.payment_id
      ? await supabase.from('payments').update(payload).eq('payment_id', f.payment_id)
      : await supabase.from('payments').insert({ ...payload, patient_id: Number(f.patient_id) });
    if (res.error) return setFormError(friendlyError(res.error));
    setEditing(null);
    load();
  };

  const markPaid = async (r) => {
    const { error } = await supabase.from('payments')
      .update({ payment_status: 'Paid', payment_method: r.payment_method || 'Cash', payment_date: todayISO() })
      .eq('payment_id', r.payment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const remove = async (r) => {
    if (!confirm(`Delete payment record #${r.payment_id}?`)) return;
    const { error } = await supabase.from('payments').delete().eq('payment_id', r.payment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const sum = (s) => rows.filter((r) => r.payment_status === s).reduce((t, r) => t + Number(r.amount), 0);
  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Payments" subtitle="A pending payment is created automatically for every booked appointment.">
        <button className="btn btn-primary" onClick={openNew}>+ Record payment</button>
      </PageHeader>
      <Alert>{error}</Alert>
      <div className="stats">
        <StatCard label="Collected" value={formatMoney(sum('Paid'))} accent="teal" />
        <StatCard label="Pending" value={formatMoney(sum('Pending'))} accent="amber" />
        <StatCard label="Refunded" value={formatMoney(sum('Refunded'))} />
      </div>
      <PaymentsTable
        rows={rows}
        actions={(r) => (
          <>
            {r.payment_status === 'Pending' && <button className="btn btn-sm btn-primary" onClick={() => markPaid(r)}>Mark paid</button>}
            <button className="btn btn-sm btn-light" onClick={() => { setFormError(''); setEditing({ ...r }); }}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Delete</button>
          </>
        )}
      />

      {editing && (
        <Modal title={editing.payment_id ? `Edit payment #${editing.payment_id}` : 'Record payment'} onClose={() => setEditing(null)}>
          <Alert>{formError}</Alert>
          {editing.payment_id ? (
            <p className="muted">Patient: <strong>{editing.patient_name}</strong>{editing.doctor_name && <> · {editing.doctor_name}</>}</p>
          ) : (
            <label>Patient
              <select value={editing.patient_id} onChange={set('patient_id')}>
                <option value="">Select patient…</option>
                {patients.map((p) => <option key={p.patient_id} value={p.patient_id}>{p.full_name} (#{p.patient_id})</option>)}
              </select>
            </label>
          )}
          <label>Description
            <input value={editing.description || ''} onChange={set('description')} placeholder="e.g. Lab test, X-ray (leave empty for consultation fee)" />
          </label>
          <div className="grid-2">
            <label>Amount (Rs.)<input type="number" min="1" step="0.01" value={editing.amount} onChange={set('amount')} /></label>
            <label>Payment date<input type="date" value={editing.payment_date || ''} onChange={set('payment_date')} /></label>
            <label>Method
              <select value={editing.payment_method || ''} onChange={set('payment_method')}>
                <option value="">—</option><option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Online</option>
              </select>
            </label>
            <label>Status
              <select value={editing.payment_status} onChange={set('payment_status')}>
                <option>Pending</option><option>Paid</option><option>Refunded</option><option>Cancelled</option>
              </select>
            </label>
          </div>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save}>Save</button>
          </div>
        </Modal>
      )}
    </>
  );
}
