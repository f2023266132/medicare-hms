import { useMemo, useState } from 'react';
import { StatusBadge, Empty } from './ui.jsx';
import { formatDate, formatTime, todayISO } from '../lib/helpers.js';

/**
 * Searchable / filterable appointments table.
 * rows: from v_appointment_details
 * show: which name columns to show ('patient', 'doctor')
 * actions: (row) => JSX
 */
export default function AppointmentsTable({ rows, show = ['patient', 'doctor'], actions, defaultWhen = 'all' }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [when, setWhen] = useState(defaultWhen);

  const filtered = useMemo(() => {
    const today = todayISO();
    const text = q.trim().toLowerCase();
    return rows
      .filter((r) => !status || r.status === status)
      .filter((r) => when === 'all' || (when === 'upcoming' ? r.appointment_date >= today : r.appointment_date < today))
      .filter((r) =>
        !text ||
        [r.patient_name, r.doctor_name, r.department_name, r.reason, String(r.appointment_id)]
          .some((v) => (v || '').toLowerCase().includes(text))
      )
      .sort((a, b) =>
        when === 'past'
          ? (b.appointment_date + b.appointment_time).localeCompare(a.appointment_date + a.appointment_time)
          : (a.appointment_date + a.appointment_time).localeCompare(b.appointment_date + b.appointment_time)
      );
  }, [rows, q, status, when]);

  return (
    <div className="card">
      <div className="filters">
        <input placeholder="Search name, department, reason…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option>Scheduled</option><option>Completed</option><option>Cancelled</option><option>No-Show</option>
        </select>
        <select value={when} onChange={(e) => setWhen(e.target.value)}>
          <option value="all">All dates</option>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <Empty>No appointments found.</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Time</th>
                {show.includes('patient') && <th>Patient</th>}
                {show.includes('doctor') && <th>Doctor</th>}
                <th>Department</th>
                <th>Reason</th>
                <th>Status</th>
                {actions && <th></th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.appointment_id}>
                  <td>{r.appointment_id}</td>
                  <td>{formatDate(r.appointment_date)}</td>
                  <td>{formatTime(r.appointment_time)}</td>
                  {show.includes('patient') && <td>{r.patient_name}</td>}
                  {show.includes('doctor') && <td>{r.doctor_name}</td>}
                  <td>{r.department_name}</td>
                  <td className="clip">{r.reason}</td>
                  <td><StatusBadge status={r.status} /></td>
                  {actions && <td className="actions">{actions(r)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
