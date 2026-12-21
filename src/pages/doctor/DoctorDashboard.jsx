import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, StatCard, StatusBadge, Empty } from '../../components/ui.jsx';
import { formatTime, todayISO } from '../../lib/helpers.js';

export default function DoctorDashboard() {
  const { profile } = useAuth();
  const doctor = profile?.doctor;
  const [appts, setAppts] = useState([]);
  const [rxCount, setRxCount] = useState(0);

  useEffect(() => {
    if (!doctor) return;
    supabase.from('v_appointment_details').select('*').eq('doctor_id', doctor.doctor_id)
      .order('appointment_time').then(({ data }) => setAppts(data || []));
    supabase.from('prescriptions').select('prescription_id', { count: 'exact', head: true }).eq('doctor_id', doctor.doctor_id)
      .then(({ count }) => setRxCount(count || 0));
  }, [doctor]);

  if (!doctor) return <Empty>Your doctor profile is not set up yet. Ask an administrator.</Empty>;

  const today = todayISO();
  const todays = appts.filter((a) => a.appointment_date === today && a.status !== 'Cancelled');
  const upcoming = appts.filter((a) => a.appointment_date > today && a.status === 'Scheduled');
  const patients = new Set(appts.map((a) => a.patient_id)).size;

  return (
    <>
      <PageHeader title={`Good day, ${doctor.full_name}`} subtitle={`${doctor.specialization_name} · ${doctor.department_name}`}>
        <Link className="btn btn-primary" to="/doctor/appointments">View all appointments</Link>
      </PageHeader>
      <div className="stats">
        <StatCard label="Today's appointments" value={todays.length} accent="teal" />
        <StatCard label="Upcoming" value={upcoming.length} />
        <StatCard label="Patients seen / booked" value={patients} />
        <StatCard label="Prescriptions written" value={rxCount} />
      </div>
      <div className="card">
        <h3>Today's schedule</h3>
        {todays.length === 0 ? (
          <Empty>No appointments today.</Empty>
        ) : (
          <ul className="list">
            {todays.map((a) => (
              <li key={a.appointment_id}>
                <div>
                  <strong>{formatTime(a.appointment_time)}</strong> · {a.patient_name}
                  <div className="muted small">{a.reason || 'No reason given'}</div>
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
