import { useMemo, useState } from 'react';
import { StatusBadge, Empty } from './ui.jsx';
import { formatDate, formatMoney } from '../lib/helpers.js';

// rows from v_payment_details
export default function PaymentsTable({ rows, showPatient = true, actions }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows
      .filter((r) => !status || r.payment_status === status)
      .filter((r) => !t || [r.patient_name, r.doctor_name, r.payment_method, r.description, String(r.payment_id)]
        .some((v) => (v || '').toLowerCase().includes(t)));
  }, [rows, q, status]);

  const total = filtered.reduce((s, r) => s + Number(r.amount), 0);

  return (
    <div className="card">
      <div className="filters">
        <input placeholder="Search patient, doctor, method…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option>Pending</option><option>Paid</option><option>Refunded</option><option>Cancelled</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <Empty>No payment records.</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                {showPatient && <th>Patient</th>}
                <th>Doctor</th>
                <th>For</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Payment date</th>
                <th>Status</th>
                {actions && <th></th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.payment_id}>
                  <td>{r.payment_id}</td>
                  {showPatient && <td>{r.patient_name}</td>}
                  <td>{r.doctor_name || '—'}</td>
                  <td>{r.description}<div className="muted small">{r.appointment_id ? `Appt #${r.appointment_id} · ${formatDate(r.appointment_date)}` : 'Walk-in charge'}</div></td>
                  <td>{formatMoney(r.amount)}</td>
                  <td>{r.payment_method || '—'}</td>
                  <td>{formatDate(r.payment_date)}</td>
                  <td><StatusBadge status={r.payment_status} /></td>
                  {actions && <td className="actions">{actions(r)}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={showPatient ? 4 : 3}><strong>Total (filtered)</strong></td>
                <td colSpan={actions ? 5 : 4}><strong>{formatMoney(total)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
