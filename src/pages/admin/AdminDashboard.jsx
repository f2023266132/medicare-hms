import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, StatCard, StatusBadge, Empty } from '../../components/ui.jsx';
import { formatMoney, formatTime, todayISO } from '../../lib/helpers.js';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [depts, setDepts] = useState([]);
  const [today, setToday] = useState([]);

  useEffect(() => {
    supabase.from('v_hospital_stats').select('*').single().then(({ data }) => setStats(data));
    supabase.from('v_department_summary').select('*').order('department_name').then(({ data }) => setDepts(data || []));
    supabase.from('v_appointment_details').select('*').eq('appointment_date', todayISO())
      .order('appointment_time').then(({ data }) => setToday(data || []));
  }, []);

  const s = stats || {};
  const maxAppts = Math.max(1, ...depts.map((d) => d.appointment_count));

  return (
    <>
      <PageHeader title="Hospital overview" subtitle="Live summary of patients, doctors, appointments and payments." />
      <div className="stats">
        <StatCard label="Patients" value={s.total_patients ?? '…'} accent="teal" />
        <StatCard label="Doctors" value={s.total_doctors ?? '…'} />
        <StatCard label="Departments" value={s.total_departments ?? '…'} />
        <StatCard label="Today's appointments" value={s.today_appointments ?? '…'} />
        <StatCard label="Upcoming appointments" value={s.upcoming_appointments ?? '…'} />
        <StatCard label="Revenue collected" value={formatMoney(s.total_revenue)} accent="teal" />
        <StatCard label="Pending payments" value={formatMoney(s.pending_amount)} accent="amber" />
      </div>
      <p className="muted small source">Source: view <code>v_hospital_stats</code> (aggregate subqueries)</p>

      <div className="two-col">
        <div className="card">
          <h3>Departments</h3>
          <p className="muted small source">Source: view <code>v_department_summary</code> (LEFT JOIN · GROUP BY)</p>
          {depts.length === 0 ? <Empty>No departments.</Empty> : (
            <table className="compact">
              <thead><tr><th>Department</th><th>Doctors</th><th>Appointments</th><th>Revenue</th><th style={{ width: '25%' }}></th></tr></thead>
              <tbody>
                {depts.map((d) => (
                  <tr key={d.department_id}>
                    <td>{d.department_name}</td>
                    <td>{d.doctor_count}</td>
                    <td>{d.appointment_count} <span className="muted small">({d.completed_count} done)</span></td>
                    <td>{formatMoney(d.revenue)}</td>
                    <td><div className="bar"><span style={{ width: `${(d.appointment_count / maxAppts) * 100}%` }} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h3>Today's appointments</h3>
          {today.length === 0 ? <Empty>None today.</Empty> : (
            <ul className="list">
              {today.map((a) => (
                <li key={a.appointment_id}>
                  <div>
                    <strong>{formatTime(a.appointment_time)}</strong> · {a.patient_name}
                    <div className="muted small">{a.doctor_name} · {a.department_name}</div>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
