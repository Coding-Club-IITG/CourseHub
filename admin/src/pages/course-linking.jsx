import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageHeading, ModeSwitch, FormFooter } from "@/components/ui/page";
import { normalizeCourseCode } from "@/lib/course-code";
import { API_BASE_URL } from "@/apis/server";

const CourseLinking = () => {
  const [activeTab, setActiveTab] = useState("manual");

  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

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
    if (results?.preview) formData.append("revision", results.revision);

    try {
      const response = await fetch(
        `${API_BASE_URL}api/admin/courses/bulk-link`,
        {
          method: "POST",
          body: formData,
          credentials: "include",
        },
      );

      if (response.status === 409) {
        setError("The CSV or course data changed. Preview the links again.");
        return;
      }
      if (!response.ok) throw Error();
      const { summary } = await response.json();
      if (
        !Number.isInteger(summary?.success) ||
        (summary.preview && !summary.revision) ||
        !Number.isInteger(summary?.failed) ||
        !Array.isArray(summary.errors)
      )
        throw Error();
      setResults(summary);
      if (!summary.preview) {
        document.getElementById("csv-upload").value = "";
        setFile(null);
      }
    } catch {
      setError("Couldn't link these courses. Check your CSV and try again.");
    } finally {
      setUploading(false);
    }
  };

  const oldCode = normalizeCourseCode(manualOldCode);
  const newCode = normalizeCourseCode(manualNewCode);
  const handleManualLink = async () => {
    if (manualLoading) return;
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
          },
          body: JSON.stringify({
            legacyCode: oldCode,
          }),
          credentials: "include",
        },
      );

      if (!response.ok) throw Error();
      const { impact } = await response.json();
      const conflicts = impact?.conflicts?.join(", ");
      setManualSuccess(
        oldCode +
          " linked to " +
          newCode +
          "." +
          (conflicts
            ? " Kept both sets of folders for " + conflicts + "."
            : ""),
      );
      setManualOldCode("");
      setManualNewCode("");
    } catch {
      setManualError(
        "Couldn't link these courses. Check both codes and try again.",
      );
    } finally {
      setManualLoading(false);
    }
  };

  const manual = activeTab === "manual";
  const busy = manualLoading || uploading;
  const problem = manual ? manualError : error;
  return (
    <div className="admin-page">
      <div className="max-w-[820px]">
        <PageHeading
          title="Course linking"
          description="Show a legacy course's folders under a new code. Both courses keep their existing years and files."
        />
        <form
          className="rounded-xl border wrap-anywhere"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual) handleManualLink();
            else handleUpload();
          }}
        >
          <div className="p-4 sm:p-6 space-y-5">
            <ModeSwitch
              options={[
                ["manual", "One link"],
                ["bulk", "CSV upload"],
              ]}
              disabled={busy}
              value={activeTab}
              onChange={(mode) => {
                if (mode === activeTab) return;
                setActiveTab(mode);
                setFile(null);
                setResults(null);
                setManualSuccess(null);
                setError(null);
                setManualError(null);
              }}
            />
            {manual ? (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="font-bold min-w-0">
                    Legacy course code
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
                  <label className="font-bold min-w-0">
                    New course code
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
                <Alert variant="info" role="status">
                  {oldCode && newCode && oldCode !== newCode ? (
                    <>
                      Show folders from <strong>{oldCode}</strong> under{" "}
                      <strong>{newCode}</strong>.
                    </>
                  ) : (
                    "Enter two different codes to check the link direction."
                  )}
                </Alert>
              </>
            ) : (
              <>
                <p>
                  Put the legacy code first and the new code second. Headers are
                  optional.
                </p>
                <label className="block font-bold">
                  Links CSV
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
                <Alert variant="info" role="note">
                  <strong>Example row</strong> &nbsp; CS101,CSN101
                </Alert>
              </>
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
                  {results.success} {results.preview ? "ready" : "linked"} ·{" "}
                  {results.failed} failed
                </AlertTitle>
                <AlertDescription>
                  {results.preview &&
                    "Review the pairs before linking. Nothing has changed yet."}
                  <ul>
                    {results.links.map(
                      (
                        { oldCode, newCode, years, conflicts, emptyFolders },
                        i,
                      ) => (
                        <li key={i}>
                          {oldCode} → {newCode} ·{" "}
                          {years.join(", ") || "No new years"}
                          {conflicts.length
                            ? " · Keep both for " + conflicts.join(", ")
                            : ""}
                          {emptyFolders > 0
                            ? " · Replace " + emptyFolders + " empty folders"
                            : ""}
                        </li>
                      ),
                    )}
                  </ul>
                  {results.failed > 0 ? (
                    <>
                      <p className="mt-2 font-bold">
                        {results.preview
                          ? "These pairs will be skipped."
                          : "These pairs were skipped. Review them before retrying."}
                      </p>
                      <ul>
                        {results.errors.map(
                          ({ oldCode, newCode, error }, i) => (
                            <li key={i}>
                              {oldCode} → {newCode} · {error}
                            </li>
                          ),
                        )}
                      </ul>
                    </>
                  ) : !results.success ? (
                    <p>No course pairs were found. Check the column order.</p>
                  ) : null}
                </AlertDescription>
              </Alert>
            )}
          </div>
          <FormFooter note="Shared folders remain accessible from both courses.">
            <Button
              disabled={
                busy ||
                (!manual && (!file || (results?.preview && !results.success)))
              }
              type="submit"
            >
              {busy
                ? "Processing…"
                : manual
                  ? "Link courses"
                  : results?.preview
                    ? "Link reviewed pairs"
                    : "Preview links"}
            </Button>
          </FormFooter>
        </form>
      </div>
    </div>
  );
};
export default CourseLinking;
