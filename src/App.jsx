import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { isConfigured } from './lib/supabaseClient.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';

import PatientDashboard from './pages/patient/PatientDashboard.jsx';
import FindDoctors from './pages/patient/FindDoctors.jsx';
import MyAppointments from './pages/patient/MyAppointments.jsx';
import MyPrescriptions from './pages/patient/MyPrescriptions.jsx';
import MyPayments from './pages/patient/MyPayments.jsx';
import Profile from './pages/patient/Profile.jsx';

import DoctorDashboard from './pages/doctor/DoctorDashboard.jsx';
import DoctorAppointments from './pages/doctor/DoctorAppointments.jsx';
import DoctorPatients from './pages/doctor/DoctorPatients.jsx';
import DoctorPrescriptions from './pages/doctor/DoctorPrescriptions.jsx';

import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import ManageDepartments from './pages/admin/ManageDepartments.jsx';
import ManageDoctors from './pages/admin/ManageDoctors.jsx';
import ManagePatients from './pages/admin/ManagePatients.jsx';
import ManageAppointments from './pages/admin/ManageAppointments.jsx';
import ManagePayments from './pages/admin/ManagePayments.jsx';
import Reports from './pages/admin/Reports.jsx';

function Protected({ allow, children }) {
  const { session, role, loading, profile } = useAuth();
  if (loading || (session && !profile)) return <div className="center-screen">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (allow && !allow.includes(role)) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

function HomeRedirect() {
  const { session, role, loading, profile } = useAuth();
  if (loading || (session && !profile)) return <div className="center-screen">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (role === 'admin') return <Navigate to="/admin" replace />;
  if (role === 'doctor') return <Navigate to="/doctor" replace />;
  if (role === 'patient') return <Navigate to="/patient" replace />;
  return (
    <div className="center-screen">
      <div className="card narrow">
        <h2>Account setup incomplete</h2>
        <p>Your login works, but no profile was found in the database. Make sure the SQL files were run in Supabase before you registered, then register again.</p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h2>Supabase is not connected</h2>
          <p>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> as environment variables
            (in a <code>.env</code> file locally, or in Vercel → Settings → Environment Variables) and redeploy.</p>
        </div>
      </div>
    );
  }

  const P = (allow, el) => <Protected allow={allow}>{el}</Protected>;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route path="/patient" element={P(['patient'], <PatientDashboard />)} />
      <Route path="/patient/doctors" element={P(['patient'], <FindDoctors />)} />
      <Route path="/patient/appointments" element={P(['patient'], <MyAppointments />)} />
      <Route path="/patient/prescriptions" element={P(['patient'], <MyPrescriptions />)} />
      <Route path="/patient/payments" element={P(['patient'], <MyPayments />)} />
      <Route path="/patient/profile" element={P(['patient'], <Profile />)} />

      <Route path="/doctor" element={P(['doctor'], <DoctorDashboard />)} />
      <Route path="/doctor/appointments" element={P(['doctor'], <DoctorAppointments />)} />
      <Route path="/doctor/patients" element={P(['doctor'], <DoctorPatients />)} />
      <Route path="/doctor/prescriptions" element={P(['doctor'], <DoctorPrescriptions />)} />

      <Route path="/admin" element={P(['admin'], <AdminDashboard />)} />
      <Route path="/admin/departments" element={P(['admin'], <ManageDepartments />)} />
      <Route path="/admin/doctors" element={P(['admin'], <ManageDoctors />)} />
      <Route path="/admin/patients" element={P(['admin'], <ManagePatients />)} />
      <Route path="/admin/appointments" element={P(['admin'], <ManageAppointments />)} />
      <Route path="/admin/payments" element={P(['admin'], <ManagePayments />)} />
      <Route path="/admin/reports" element={P(['admin'], <Reports />)} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
