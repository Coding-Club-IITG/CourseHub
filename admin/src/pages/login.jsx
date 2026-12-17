import Masthead from "@/components/masthead";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminLogin } from "@/apis/auth";

export default function Login() {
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
      window.location.href = "/admin/"; // redirect to admin home
    } catch (error) {
      setError(
        [401, 403].includes(error.status)
          ? "Check your user ID and password."
          : "Couldn’t reach the sign-in service. Try again.",
      );
      setLoading(false);
    }
  };

  return (
    <>
      <Masthead />
      <div className="py-[12vh] px-4">
        <div className="mx-auto max-w-md bg-white border rounded-xl p-5 sm:p-6 shadow-sm">
          <h1 className="text-2xl font-bold mb-2">Admin sign in</h1>
          <p className="text-gray-600 mb-6">
            Use your administrator account to continue.
          </p>
          {error && (
            <p role="alert" className="text-danger mb-4">
              {error}
            </p>
          )}
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="user-id"
                className="block text-sm text-gray-700 mb-1"
              >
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
              <label
                htmlFor="password"
                className="block text-sm text-gray-700 mb-1"
              >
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
            <Button
              type="submit"
              className="w-full bg-brand text-black hover:bg-brand/90"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </div>
      </div>
    </>
  );
}
