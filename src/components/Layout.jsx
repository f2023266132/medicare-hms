import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const MENUS = {
  patient: [
    ['/patient', 'Dashboard'],
    ['/patient/doctors', 'Find a Doctor'],
    ['/patient/appointments', 'My Appointments'],
    ['/patient/prescriptions', 'Prescriptions'],
    ['/patient/payments', 'Payments'],
    ['/patient/profile', 'My Profile'],
  ],
  doctor: [
    ['/doctor', 'Dashboard'],
    ['/doctor/appointments', 'Appointments'],
    ['/doctor/patients', 'My Patients'],
    ['/doctor/prescriptions', 'Prescriptions'],
  ],
  admin: [
    ['/admin', 'Dashboard'],
    ['/admin/departments', 'Departments'],
    ['/admin/doctors', 'Doctors'],
    ['/admin/patients', 'Patients'],
    ['/admin/appointments', 'Appointments'],
    ['/admin/payments', 'Payments'],
    ['/admin/reports', 'Reports'],
  ],
};

export default function Layout({ children }) {
  const { role, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const name =
    profile?.patient?.full_name || profile?.doctor?.full_name || profile?.admin?.full_name || profile?.user?.username;

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-icon">+</span> MediCare
        </div>
        <div className="role-chip">{role}</div>
        <nav>
          {(MENUS[role] || []).map(([to, label]) => (
            <NavLink key={to} to={to} end onClick={() => setOpen(false)}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-name">{name}</div>
          <div className="user-email">{profile?.user?.email}</div>
          <button className="btn btn-light full" onClick={handleLogout}>Log out</button>
        </div>
      </aside>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <span className="topbar-title">MediCare Hospital Management System</span>
        </header>
        <div className="content">{children}</div>
      </main>
    </div>
  );
}
