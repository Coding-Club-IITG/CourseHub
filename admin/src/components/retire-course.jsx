import { useState, useEffect } from "react";
import { ConfirmDialog } from "./ui/modal";
import { retirementImpact, deleteCourse } from "@/apis/courses";

export default function RetireCourse({ course, onCancel, onSuccess }) {
  const [impact, setImpact] = useState(null);
  const code = course.code;
  useEffect(() => {
    let active = true;
    retirementImpact(code)
      .then((data) => {
        if (active) setImpact(data);
      })
      .catch(() => {
        if (active) setImpact({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [code]);
  return (
    <ConfirmDialog
      title={"Retire " + code + "?"}
      confirm="Retire course"
      disabled={!impact?.revision}
      onConfirm={() => deleteCourse(code, impact.revision)}
      onCancel={onCancel}
      onSuccess={onSuccess}
      failure="Couldn't retire the course. Close and review the references again."
    >
      <p>
        <strong>{code}</strong> {course.name}
      </p>
      <p className="mt-3">
        {!impact ? (
          "Checking course references…"
        ) : impact.failed ? (
          "Couldn't verify the references. No changes made."
        ) : (
          <>
            This removes the course from student lists and prevents automatic
            recreation.
            <br />
            {impact.files} exclusive files to delete. {impact.preserved} shared
            files to keep.
            <br />
            This cannot be undone.
          </>
        )}
      </p>
    </ConfirmDialog>
  );
}
