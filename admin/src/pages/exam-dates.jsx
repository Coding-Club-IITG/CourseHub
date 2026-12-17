import { useState, useEffect } from "react";
import { toast } from "../feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchExamDates, saveExamDates } from "@/apis/event";

import { ListError } from "@/components/ui/list-error";

const groups = { firstYearDates: "1st Year", otherDates: "2nd+ Year" };
const fields = { midSem: "Mid-Sem", endSem: "End-Sem" };

function validate({ midSem, endSem }) {
  if (!midSem || !endSem) return "Choose both exam dates.";
  if (endSem < midSem) return "End-Sem must be on or after Mid-Sem.";
  return "";
}

export default function ExamDates() {
  const [dates, setDates] = useState(null);
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    let active = true;
    fetchExamDates()
      .then((data) => {
        if (!data.firstYearDates || !data.otherDates) throw Error();
        if (active) setDates(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const save = async (event) => {
    event.preventDefault();
    if (saving || !dates) return;
    setSubmitted(true);
    if (Object.keys(groups).some((key) => validate(dates[key]))) return;
    setSaveError(false);
    setSaving(true);
    try {
      const result = await saveExamDates(
        dates.firstYearDates,
        dates.otherDates,
      );
      setDates(result);
      setSubmitted(false);
      toast.success("Exam dates saved");
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <form noValidate onSubmit={save} className="space-y-6 p-4 md:p-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold">Exam Dates</h1>
        <p className="text-gray-600 mt-1">
          Mid-Sem and End-Sem dates shown to students (IST)
        </p>
      </div>
      {failed ? (
        <ListError
          title="Couldn’t load exam dates"
          onRetry={() => {
            setFailed(false);
            retry((v) => v + 1);
          }}
        />
      ) : !dates ? (
        <p role="status">Loading exam dates…</p>
      ) : (
        <>
          {Object.entries(groups).map(([key, title]) => {
            const error = submitted && validate(dates[key]);
            const errorId = key + "-error";
            return (
              <fieldset
                key={key}
                className="bg-white border rounded-xl px-4 py-5 sm:p-6 min-w-0"
              >
                <legend className="text-lg font-bold px-1">{title}</legend>
                <div className="grid sm:grid-cols-2 gap-4">
                  {Object.entries(fields).map(([field, label]) => {
                    const value = dates[key][field] || "";
                    const invalid =
                      !!error &&
                      (!value || (field === "endSem" && !!dates[key].midSem));
                    return (
                      <label
                        key={field}
                        className="text-sm font-medium min-w-0"
                      >
                        {label}
                        <Input
                          required
                          type="date"
                          className="mt-2"
                          value={value}
                          disabled={saving}
                          aria-invalid={invalid}
                          aria-describedby={invalid ? errorId : undefined}
                          onChange={(e) => {
                            setSaveError(false);
                            setDates({
                              ...dates,
                              [key]: { ...dates[key], [field]: e.target.value },
                            });
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
                {error && (
                  <p id={errorId} role="alert" className="mt-3 text-danger">
                    {error}
                  </p>
                )}
              </fieldset>
            );
          })}
          {saveError && (
            <p role="alert" className="text-danger">
              Couldn’t save exam dates. Try again.
            </p>
          )}
          <Button disabled={saving} type="submit">
            {saving ? "Saving…" : "Save"}
          </Button>
        </>
      )}
    </form>
  );
}
