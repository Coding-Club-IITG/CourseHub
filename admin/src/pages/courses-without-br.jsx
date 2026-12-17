import { ListError } from "@/components/ui/list-error";
import { useState, useEffect } from "react";
import CoursesWithoutBRTable from "../components/courses-without-br-table";
import { fetchCoursesWithoutBR } from "@/apis/br";

export default function CoursesWithoutBR() {
  const [revision, reload] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    fetchCoursesWithoutBR()
      .then(({ coursesWithoutBR }) => {
        if (!Array.isArray(coursesWithoutBR)) throw Error();
        if (active) setResult({ revision, courses: coursesWithoutBR });
      })
      .catch(() => {
        if (active) setResult({ revision, error: true });
      });
    return () => {
      active = false;
    };
  }, [revision]);
  return (
    <div className="p-4 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Courses Without BR</h1>
        <p className="text-gray-600 mt-1">
          Courses that don't have a branch representative assigned yet
        </p>
      </div>
      <div className="bg-white rounded-xl border p-3 sm:p-6">
        {result?.revision !== revision ? (
          <p role="status">Loading courses…</p>
        ) : result.error ? (
          <ListError
            title="Couldn’t load courses without a BR"
            onRetry={() => reload((v) => v + 1)}
          />
        ) : (
          <CoursesWithoutBRTable courses={result.courses} />
        )}
      </div>
    </div>
  );
}
