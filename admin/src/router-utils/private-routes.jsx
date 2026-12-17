import Masthead from "@/components/masthead";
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
      <div className="w-full">
        <Masthead />
        <p className="p-6 text-slate-600" role="status">
          Checking session…
        </p>
      </div>
    );
  if (!ok) return <Navigate to="/admin/login" replace />;
  return (
    <div className="md:grid md:grid-cols-[232px_minmax(0,1fr)] md:grid-rows-[auto_1fr] min-h-dvh">
      <Sidebar />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
