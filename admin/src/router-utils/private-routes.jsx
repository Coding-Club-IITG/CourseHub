import AccessPage from "@/components/access-page";
import { useEffect, useState } from "react";
import { useReminderList, Reminders, semesterPath } from "@/apis/reminders";
import { Navigate, useLocation } from "react-router-dom";
import Sidebar from "@/components/sidebar";
import { checkAdminSession } from "@/apis/auth";

export default function PrivateRoute({ children }) {
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const isOk = await checkAdminSession();
        if (mounted) setOk(isOk);
      } catch {
        if (mounted) setOk(false);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (loading)
    return (
      <AccessPage>
        <div role="status">
          <h1 className="font-bold text-2xl">Checking your session…</h1>
          <p className="mt-1 text-muted-foreground">Opening the admin panel.</p>
        </div>
      </AccessPage>
    );
  if (!ok)
    return (
      <Navigate
        to="/admin/login"
        replace
        state={
          location.pathname === semesterPath
            ? { semester: location.search }
            : null
        }
      />
    );
  return <AdminLayout>{children}</AdminLayout>;
}
function AdminLayout({ children }) {
  const reminders = useReminderList();
  return (
    <div className="admin-layout">
      <Reminders.Provider value={reminders}>
        <Sidebar />
        <main className="min-w-0">{children}</main>
      </Reminders.Provider>
    </div>
  );
}
