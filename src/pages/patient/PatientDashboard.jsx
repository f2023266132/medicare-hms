import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, StatCard, StatusBadge, Empty } from '../../components/ui.jsx';
import { formatDate, formatTime, formatMoney, todayISO } from '../../lib/helpers.js';

export default function PatientDashboard() {
  const { profile } = useAuth();
  const [appts, setAppts] = useState([]);
  const [payments, setPayments] = useState([]);
  const [rxCount, setRxCount] = useState(0);

  useEffect(() => {
    supabase.from('v_appointment_details').select('*').order('appointment_date').then(({ data }) => setAppts(data || []));
    supabase.from('payments').select('amount, payment_status').then(({ data }) => setPayments(data || []));
    supabase.from('prescriptions').select('prescription_id', { count: 'exact', head: true }).then(({ count }) => setRxCount(count || 0));
  }, []);

  const today = todayISO();
  const upcoming = appts.filter((a) => a.status === 'Scheduled' && a.appointment_date >= today);
  const due = payments.filter((p) => p.payment_status === 'Pending').reduce((s, p) => s + Number(p.amount), 0);

  return (
    <>
      <PageHeader title={`Welcome, ${profile?.patient?.full_name?.split(' ')[0] || 'there'}`} subtitle="Here is an overview of your care.">
        <Link className="btn btn-primary" to="/patient/doctors">Book an appointment</Link>
      </PageHeader>

      <div className="stats">
        <StatCard label="Upcoming appointments" value={upcoming.length} accent="teal" />
        <StatCard label="Total visits" value={appts.filter((a) => a.status === 'Completed').length} />
        <StatCard label="Prescriptions" value={rxCount} />
        <StatCard label="Amount due" value={formatMoney(due)} accent={due > 0 ? 'amber' : ''} />
      </div>

      <div className="card">
        <h3>Next appointments</h3>
        {upcoming.length === 0 ? (
          <Empty>No upcoming appointments. <Link to="/patient/doctors">Find a doctor</Link></Empty>
        ) : (
          <ul className="list">
            {upcoming.slice(0, 5).map((a) => (
              <li key={a.appointment_id}>
                <div>
                  <strong>{a.doctor_name}</strong> <span className="muted">· {a.specialization_name}</span>
                  <div className="muted small">{formatDate(a.appointment_date)} at {formatTime(a.appointment_time)} · {a.department_name}</div>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
