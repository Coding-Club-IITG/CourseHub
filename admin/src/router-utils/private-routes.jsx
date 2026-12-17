import AccessPage from "@/components/access-page";
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import Sidebar from "@/components/sidebar";
import { checkAdminSession } from "@/apis/auth";

export default function PrivateRoute({ children }) {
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
  if (!ok) return <Navigate to="/admin/login" replace />;
  return (
    <div className="admin-layout">
      <Sidebar />
      <main className="min-w-0">{children}</main>
    </div>
  );
}
