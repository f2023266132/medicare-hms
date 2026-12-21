import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null); // { user, patient, doctor, admin }
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (sess) => {
    if (!sess) {
      setProfile(null);
      return;
    }
    const { data: user } = await supabase
      .from('users')
      .select('*')
      .eq('auth_id', sess.user.id)
      .maybeSingle();

    if (!user) {
      setProfile({ user: null });
      return;
    }

    let patient = null, doctor = null, admin = null;
    if (user.role === 'patient') {
      ({ data: patient } = await supabase.from('patients').select('*').eq('user_id', user.user_id).maybeSingle());
    } else if (user.role === 'doctor') {
      const { data: d } = await supabase.from('doctors').select('doctor_id').eq('user_id', user.user_id).maybeSingle();
      if (d) {
        ({ data: doctor } = await supabase.from('v_doctor_directory').select('*').eq('doctor_id', d.doctor_id).maybeSingle());
      }
    } else if (user.role === 'admin') {
      ({ data: admin } = await supabase.from('admins').select('*').eq('user_id', user.user_id).maybeSingle());
    }
    setProfile({ user, patient, doctor, admin });
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      // run outside the callback to avoid Supabase deadlocks
      setTimeout(() => loadProfile(sess), 0);
    });
    return () => listener.subscription.unsubscribe();
  }, [loadProfile]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  const value = {
    session,
    profile,
    role: profile?.user?.role ?? null,
    loading,
    signOut,
    refreshProfile: () => loadProfile(session),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
