import { useMemo, useState } from 'react';
import { Empty } from './ui.jsx';
import { formatDate } from '../lib/helpers.js';

// Card list of prescriptions with search. rows from v_prescription_details
export default function PrescriptionList({ rows, showPatient = true, showDoctor = true, actions }) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) =>
      !t || [r.patient_name, r.doctor_name, r.medication_details, r.instructions]
        .some((v) => (v || '').toLowerCase().includes(t))
    );
  }, [rows, q]);

  return (
    <>
      <div className="card filters single">
        <input placeholder="Search medicine, patient or doctor…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {filtered.length === 0 ? (
        <Empty>No prescriptions found.</Empty>
      ) : (
        <div className="rx-grid">
          {filtered.map((r) => (
            <div className="card rx-card" key={r.prescription_id}>
              <div className="rx-head">
                <span className="rx-symbol">℞</span>
                <div>
                  <div className="rx-date">{formatDate(r.prescription_date)}</div>
                  <div className="muted small">
                    {showPatient && <>Patient: {r.patient_name}</>}
                    {showPatient && showDoctor && ' · '}
                    {showDoctor && <>{r.doctor_name}</>}
                    {r.appointment_id && <> · Appt #{r.appointment_id}</>}
                  </div>
                </div>
              </div>
              <pre className="rx-meds">{r.medication_details}</pre>
              {r.instructions && <p className="rx-instr"><strong>Instructions:</strong> {r.instructions}</p>}
              {actions && <div className="rx-actions">{actions(r)}</div>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
