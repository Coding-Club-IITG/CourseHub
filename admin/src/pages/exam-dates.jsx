import Timetable from "@/components/timetable";
import { useState, useEffect } from "react";
import { toast } from "../feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchExamDates, saveExamDates } from "@/apis/event";

import { ListError } from "@/components/ui/list-error";

import { PageHeading, FormFooter } from "@/components/ui/page";
import { Alert } from "@/components/ui/alert";

const groups = {
  firstYearDates: "B.Tech semesters 1–2",
  otherDates: "All other students",
};
const fields = { midSem: "Mid-semester", endSem: "End-semester" };
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function validate({ midSem, endSem }) {
  if (!midSem || !endSem) return "";
  if (endSem < midSem)
    return `End-semester must be on or after ${dateLabel.format(new Date(midSem))}.`;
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
    const invalidGroup = Object.keys(groups).find((key) =>
      validate(dates[key]),
    );
    if (invalidGroup) {
      const field = dates[invalidGroup].midSem ? "endSem" : "midSem";
      event.currentTarget.elements
        .namedItem(invalidGroup + "-" + field)
        .focus();
      return;
    }
    setSaveError(false);
    setSaving(true);
    try {
      const result = await saveExamDates(
        dates.firstYearDates,
        dates.otherDates,
      );
      setDates({ ...result, term: dates.term });
      setSubmitted(false);
      toast.success("Exam dates saved");
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="admin-page">
      <div className="max-w-[820px]">
        <PageHeading
          title="Exam dates"
          description="Announce start dates in India Standard Time (IST). Published timetable dates take priority. Leave a date blank to clear its announcement."
        />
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
          <form noValidate onSubmit={save} className="rounded-xl border">
            {Object.entries(groups).map(([key, title]) => {
              const error = submitted && validate(dates[key]);
              const errorId = key + "-error";
              return (
                <fieldset
                  key={key}
                  className="px-4 py-5 sm:p-6 min-w-0 [&+fieldset]:border-t"
                >
                  <legend className="float-left w-full text-xl font-bold mb-4">
                    {title}
                  </legend>
                  <div className="clear-both grid sm:grid-cols-2 gap-4">
                    {Object.entries(fields).map(([field, label]) => {
                      const value = dates[key][field] || "";
                      const invalid =
                        !!error &&
                        (!value || (field === "endSem" && !!dates[key].midSem));
                      return (
                        <label key={field} className="font-bold min-w-0">
                          {label}
                          <Input
                            type="date"
                            name={key + "-" + field}
                            className="mt-2"
                            value={value}
                            disabled={saving}
                            aria-invalid={invalid}
                            aria-describedby={invalid ? errorId : undefined}
                            onChange={(e) => {
                              setSaveError(false);
                              setDates({
                                ...dates,
                                [key]: {
                                  ...dates[key],
                                  [field]: e.target.value,
                                },
                              });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                  {error && (
                    <Alert id={errorId} variant="destructive" className="mt-4">
                      {error}
                    </Alert>
                  )}
                </fieldset>
              );
            })}
            {saveError && (
              <p role="alert" className="mx-4 mb-4 text-danger">
                Couldn’t save exam dates. Try again.
              </p>
            )}
            <FormFooter note="Both groups are saved together.">
              <Button disabled={saving} type="submit">
                {saving ? "Saving…" : "Save dates"}
              </Button>
            </FormFooter>
          </form>
        )}
        {dates?.term && <Timetable active={dates.term} />}
      </div>
    </div>
  );
}
