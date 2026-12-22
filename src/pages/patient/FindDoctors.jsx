import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Empty, Alert } from '../../components/ui.jsx';
import BookingModal from '../../components/BookingModal.jsx';
import { formatMoney } from '../../lib/helpers.js';

export default function FindDoctors() {
  const { profile } = useAuth();
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [spec, setSpec] = useState('');
  const [booking, setBooking] = useState(null);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    supabase.from('v_doctor_directory').select('*').order('full_name').then(({ data }) => setDoctors(data || []));
    supabase.from('departments').select('*').order('department_name').then(({ data }) => setDepartments(data || []));
    supabase.from('specializations').select('*').order('specialization_name').then(({ data }) => setSpecializations(data || []));
  }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return doctors
      .filter((d) => !dept || d.department_id === Number(dept))
      .filter((d) => !spec || d.specialization_id === Number(spec))
      .filter((d) => !t || [d.full_name, d.department_name, d.specialization_name].some((v) => v.toLowerCase().includes(t)));
  }, [doctors, q, dept, spec]);

  return (
    <>
      <PageHeader title="Find a doctor" subtitle="Search by name, department or specialization, then book a slot." />
      <Alert type="success">{success}</Alert>
      <div className="card filters">
        <input placeholder="Search doctor name…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}
        </select>
        <select value={spec} onChange={(e) => setSpec(e.target.value)}>
          <option value="">All specializations</option>
          {specializations.map((s) => <option key={s.specialization_id} value={s.specialization_id}>{s.specialization_name}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Empty>{doctors.length === 0 ? 'No doctors have been added yet.' : 'No doctors match your search.'}</Empty>
      ) : (
        <div className="doctor-grid">
          {filtered.map((d) => (
            <div className="card doctor-card" key={d.doctor_id}>
              <div className="avatar">{d.full_name.replace(/^Dr\.?\s*/i, '').charAt(0)}</div>
              <h3>{d.full_name}</h3>
              <div className="muted">{d.specialization_name}</div>
              <div className="tag">{d.department_name}</div>
              <div className="fee">Fee: {formatMoney(d.consultation_fee)}</div>
              <button className="btn btn-primary full" onClick={() => setBooking(d)} disabled={!profile?.patient}>
                Book appointment
              </button>
            </div>
          ))}
        </div>
      )}

      {booking && (
        <BookingModal
          doctor={booking}
          patientId={profile.patient.patient_id}
          onClose={() => setBooking(null)}
          onDone={(res) => setSuccess(`Appointment #${res?.appointment_id} booked with ${booking.full_name}. Fee: Rs. ${Number(res?.fee || 0).toLocaleString()} (pending). See "My Appointments".`)}
        />
      )}
    </>
  );
}
