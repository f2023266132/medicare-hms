import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Alert } from '../../components/ui.jsx';
import PrescriptionList from '../../components/PrescriptionList.jsx';
import PrescriptionModal from '../../components/PrescriptionModal.jsx';
import { friendlyError } from '../../lib/helpers.js';

export default function DoctorPrescriptions() {
  const { profile } = useAuth();
  const doctorId = profile?.doctor?.doctor_id;
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null); // null | 'new' | row
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!doctorId) return;
    supabase.from('v_prescription_details').select('*').eq('doctor_id', doctorId)
      .order('prescription_date', { ascending: false }).then(({ data }) => setRows(data || []));
  }, [doctorId]);
  useEffect(load, [load]);

  const remove = async (r) => {
    if (!confirm('Delete this prescription?')) return;
    const { error } = await supabase.from('prescriptions').delete().eq('prescription_id', r.prescription_id);
    if (error) setError(friendlyError(error));
    load();
  };

  return (
    <>
      <PageHeader title="Prescriptions" subtitle="Prescriptions you have written.">
        <button className="btn btn-primary" onClick={() => setEditing('new')}>+ New prescription</button>
      </PageHeader>
      <Alert>{error}</Alert>
      <PrescriptionList
        rows={rows}
        showDoctor={false}
        actions={(r) => (
          <>
            <button className="btn btn-sm btn-light" onClick={() => setEditing(r)}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Delete</button>
          </>
        )}
      />
      {editing && (
        <PrescriptionModal
          existing={editing === 'new' ? null : editing}
          doctorId={doctorId}
          onClose={() => setEditing(null)}
          onDone={load}
        />
      )}
    </>
  );
}
