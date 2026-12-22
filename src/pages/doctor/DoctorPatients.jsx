import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Empty, Modal, StatusBadge } from '../../components/ui.jsx';
import { formatDate, formatTime } from '../../lib/helpers.js';

const age = (dob) => {
  if (!dob) return '—';
  const d = new Date(dob), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
};

export default function DoctorPatients() {
  const { profile } = useAuth();
  const doctorId = profile?.doctor?.doctor_id;
  const [patients, setPatients] = useState([]);
  const [appts, setAppts] = useState([]);
  const [rx, setRx] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!doctorId) return;
    // RLS only returns patients who have appointments with this doctor
    supabase.from('patients').select('*').order('full_name').then(({ data }) => setPatients(data || []));
    supabase.from('v_appointment_details').select('*').eq('doctor_id', doctorId)
      .order('appointment_date', { ascending: false }).then(({ data }) => setAppts(data || []));
    supabase.from('v_prescription_details').select('*').eq('doctor_id', doctorId)
      .order('prescription_date', { ascending: false }).then(({ data }) => setRx(data || []));
  }, [doctorId]);

  const mine = useMemo(() => {
    const ids = new Set(appts.map((a) => a.patient_id));
    const t = q.trim().toLowerCase();
    return patients.filter((p) => ids.has(p.patient_id))
      .filter((p) => !t || [p.full_name, p.phone].some((v) => (v || '').toLowerCase().includes(t)));
  }, [patients, appts, q]);

  return (
    <>
      <PageHeader title="My patients" subtitle="Patients who have booked with you. Click one to see their history." />
      <div className="card filters single">
        <input placeholder="Search patient name or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {mine.length === 0 ? <Empty>No patients yet.</Empty> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Gender</th><th>Age</th><th>Phone</th><th>Visits</th><th></th></tr></thead>
            <tbody>
              {mine.map((p) => (
                <tr key={p.patient_id}>
                  <td>{p.full_name}</td>
                  <td>{p.gender || '—'}</td>
                  <td>{age(p.date_of_birth)}</td>
                  <td>{p.phone || '—'}</td>
                  <td>{appts.filter((a) => a.patient_id === p.patient_id).length}</td>
                  <td className="actions"><button className="btn btn-sm btn-light" onClick={() => setSelected(p)}>History</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <Modal title={`${selected.full_name} — history`} onClose={() => setSelected(null)} wide>
          <p className="muted">
            {selected.gender || '—'} · Age {age(selected.date_of_birth)} · {selected.phone || 'no phone'} · {selected.address || 'no address'}
          </p>
          <h4>Appointments</h4>
          <ul className="list">
            {appts.filter((a) => a.patient_id === selected.patient_id).map((a) => (
              <li key={a.appointment_id}>
                <div>
                  {formatDate(a.appointment_date)} {formatTime(a.appointment_time)}
                  <div className="muted small">{a.reason || 'No reason given'}</div>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
          <h4>Prescriptions</h4>
          {rx.filter((r) => r.patient_id === selected.patient_id).length === 0 ? <p className="muted">None yet.</p> : (
            <ul className="list">
              {rx.filter((r) => r.patient_id === selected.patient_id).map((r) => (
                <li key={r.prescription_id} className="block">
                  <div className="muted small">{formatDate(r.prescription_date)}</div>
                  <pre className="rx-meds">{r.medication_details}</pre>
                  {r.instructions && <div className="small">{r.instructions}</div>}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
