import { useLocation } from "react-router-dom";
import { semesterPath } from "@/apis/reminders";
import AccessPage from "@/components/access-page";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminLogin } from "@/apis/auth";

export default function Login() {
  const { state } = useLocation();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      await adminLogin({ userId, password });
      window.location.replace(
        typeof state?.semester === "string"
          ? semesterPath + "?" + new URLSearchParams(state.semester)
          : "/admin/",
      );
    } catch (error) {
      setError(
        [401, 403].includes(error.status)
          ? "Check your user ID and password."
          : "Couldn't reach the sign-in service. Try again.",
      );
      setLoading(false);
    }
  };

  return (
    <AccessPage>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Admin sign in</h1>
        <p className="text-muted-foreground mt-1">
          Use your CourseHub administrator account.
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="bg-(--ch-danger-bg) text-danger px-4 py-3 rounded-lg"
        >
          {error}
        </p>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="user-id" className="block text-sm font-bold mb-1.5">
            User ID
          </label>
          <Input
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            id="user-id"
            name="username"
            autoComplete="username"
            disabled={loading}
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-bold mb-1.5">
            Password
          </label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            id="password"
            name="password"
            autoComplete="current-password"
            disabled={loading}
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AccessPage>
  );
}
