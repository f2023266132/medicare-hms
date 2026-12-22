import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, StatCard } from '../../components/ui.jsx';
import PaymentsTable from '../../components/PaymentsTable.jsx';
import { formatMoney } from '../../lib/helpers.js';

export default function MyPayments() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    supabase.from('v_payment_details').select('*').order('payment_id', { ascending: false })
      .then(({ data }) => setRows(data || []));
  }, []);

  const sum = (s) => rows.filter((r) => r.payment_status === s).reduce((t, r) => t + Number(r.amount), 0);

  return (
    <>
      <PageHeader title="My payments" subtitle="Consultation fees for your appointments. Pay at the hospital reception." />
      <div className="stats">
        <StatCard label="Paid" value={formatMoney(sum('Paid'))} accent="teal" />
        <StatCard label="Pending" value={formatMoney(sum('Pending'))} accent="amber" />
        <StatCard label="Refunded" value={formatMoney(sum('Refunded'))} />
      </div>
      <PaymentsTable rows={rows} showPatient={false} />
    </>
  );
}
