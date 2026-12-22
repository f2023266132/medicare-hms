import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader } from '../../components/ui.jsx';
import PrescriptionList from '../../components/PrescriptionList.jsx';

export default function MyPrescriptions() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    supabase.from('v_prescription_details').select('*').order('prescription_date', { ascending: false })
      .then(({ data }) => setRows(data || []));
  }, []);

  return (
    <>
      <PageHeader title="My prescriptions" subtitle="Medicines and instructions from your doctors." />
      <PrescriptionList rows={rows} showPatient={false} />
    </>
  );
}
