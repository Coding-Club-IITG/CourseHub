import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { API_BASE_URL } from "@/apis/server";

const CourseLinking = () => {
  // UI State for active tab
  const [activeTab, setActiveTab] = useState("manual"); // 'manual' or 'bulk'

  // Bulk Linking States
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  // Manual Linking States
  const [manualOldCode, setManualOldCode] = useState("");
  const [manualNewCode, setManualNewCode] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [manualError, setManualError] = useState(null);
  const [manualSuccess, setManualSuccess] = useState(null);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
    setResults(null);
    setError(null);
  };

  const handleUpload = async () => {
    if (!file || uploading) return;

    setUploading(true);
    setError(null);
    setResults(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(
        `${API_BASE_URL}api/admin/courses/bulk-link`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer admin-coursehub-cc23-golang",
          },
          body: formData,
          credentials: "include",
        },
      );

      if (!response.ok) throw Error();
      const { summary } = await response.json();
      if (
        !Number.isInteger(summary?.success) ||
        !Number.isInteger(summary?.failed) ||
        !Array.isArray(summary.errors)
      )
        throw Error();
      setResults(summary);
      document.getElementById("csv-upload").value = "";
      setFile(null);
    } catch {
      setError("Couldn’t link these courses. Check your CSV and try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleManualLink = async () => {
    if (manualLoading) return;
    const oldCode = manualOldCode.trim().toUpperCase(),
      newCode = manualNewCode.trim().toUpperCase();
    if (!oldCode || !newCode || oldCode === newCode) {
      setManualSuccess(null);
      setManualError("Enter two different course codes.");
      return;
    }

    setManualLoading(true);
    setManualError(null);
    setManualSuccess(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}api/admin/course/${encodeURIComponent(newCode.toLowerCase())}/link`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer admin-coursehub-cc23-golang",
          },
          body: JSON.stringify({
            legacyCode: manualOldCode.toUpperCase().trim(),
          }),
          credentials: "include",
        },
      );

      if (!response.ok) throw Error();
      setManualSuccess(oldCode + " linked to " + newCode + ".");
      setManualOldCode("");
      setManualNewCode("");
    } catch {
      setManualError(
        "Couldn’t link these courses. Check both codes and try again.",
      );
    } finally {
      setManualLoading(false);
    }
  };

  const manual = activeTab === "manual";
  const busy = manualLoading || uploading;
  const problem = manual ? manualError : error;
  return (
    <div className="p-4 md:p-8 space-y-6 max-w-4xl">
      <h1 className="text-2xl font-bold">Course Linking</h1>
      <p className="text-gray-700">
        Show folders from a legacy course under a new code. Existing years keep
        their files. Removing a shared folder from one course keeps it in the
        other.
      </p>
      <div className="flex flex-wrap gap-2">
        {["manual", "bulk"].map((mode) => (
          <Button
            key={mode}
            variant={activeTab === mode ? "default" : "outline"}
            aria-pressed={activeTab === mode}
            disabled={busy}
            onClick={() => {
              setActiveTab(mode);
              setFile(null);
            }}
          >
            {mode === "manual" ? "Single Course Link" : "Bulk Link (CSV)"}
          </Button>
        ))}
      </div>
      <form
        className="space-y-4 rounded-xl border bg-white p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (manual) handleManualLink();
          else handleUpload();
        }}
      >
        {manual ? (
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium">
              Legacy Course Code
              <Input
                className="mt-2"
                required
                value={manualOldCode}
                onChange={(e) => {
                  setManualOldCode(e.target.value);
                  setManualSuccess(null);
                  setManualError(null);
                }}
                disabled={busy}
                placeholder="CS101"
              />
            </label>
            <label className="text-sm font-medium">
              New Course Code
              <Input
                className="mt-2"
                required
                value={manualNewCode}
                onChange={(e) => {
                  setManualNewCode(e.target.value);
                  setManualSuccess(null);
                  setManualError(null);
                }}
                disabled={busy}
                placeholder="CSN101"
              />
            </label>
          </div>
        ) : (
          <label className="block">
            Upload a two-column CSV with the legacy code first and the new code
            second. Headers are optional.
            <Input
              className="mt-3"
              id="csv-upload"
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              disabled={busy}
              required
            />
          </label>
        )}
        {problem && <Alert variant="destructive">{problem}</Alert>}
        {manual && manualSuccess && (
          <Alert variant="success" role="status">
            {manualSuccess}
          </Alert>
        )}
        {!manual && results && (
          <Alert
            className="wrap-anywhere"
            variant={
              results.failed
                ? results.success
                  ? "warning"
                  : "destructive"
                : results.success
                  ? "success"
                  : "warning"
            }
          >
            <AlertTitle>
              {results.success} linked · {results.failed} failed
            </AlertTitle>
            <AlertDescription>
              {results.failed > 0
                ? "Check the following pairs and upload only the failed rows."
                : !results.success
                  ? "No course pairs were found. Check the column order."
                  : null}
              <ul>
                {results.errors.map(({ oldCode, newCode }, i) => (
                  <li key={i}>
                    {oldCode} → {newCode}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
        <Button disabled={busy || (!manual && !file)} type="submit">
          {busy ? "Processing…" : manual ? "Link Course" : "Upload and Link"}
        </Button>
      </form>
    </div>
  );
};
export default CourseLinking;
