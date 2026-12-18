import { toast } from "../feedback";
import { useEffect, useState, useMemo } from "react";
import { FiEdit2, FiUpload, FiTrash2, FiX, FiCheck } from "react-icons/fi";
import { fetchCoursesWithoutBR } from "@/apis/br";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Table } from "@/components/ui/table";
import { PageHeading, FilterBar, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListError } from "@/components/ui/list-error";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import CourseImport from "@/components/course-import";
import { fetchCourses, updateCourseName, deleteCourse } from "@/apis/courses";
import { normalizeCourseCode as normalize } from "@/lib/course-code";

function duplicateCodes(courses) {
  const seen = new Set(),
    duplicates = new Set();
  for (const course of courses) {
    const code = normalize(course.code);
    if (seen.has(code)) duplicates.add(code);
    seen.add(code);
  }
  return duplicates;
}

function useCoverage(courses) {
  const [result, setResult] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!courses.length) return;
    let active = true;
    fetchCoursesWithoutBR()
      .then(({ coursesWithoutBR }) => {
        const missing = new Set(coursesWithoutBR.map((c) => normalize(c.code)));
        if (active) setResult({ courses, missing });
      })
      .catch(() => {
        if (active) setResult({ courses, failed: true });
      });
    return () => {
      active = false;
    };
  }, [courses, attempt]);
  return {
    ...(result?.courses === courses ? result : null),
    retry: () => {
      setResult(null);
      retry((n) => n + 1);
    },
  };
}

function Courses() {
  const [courses, setCourses] = useState([]);
  const duplicates = useMemo(() => duplicateCodes(courses), [courses]);
  const { missing, failed, retry } = useCoverage(courses);
  const location = useLocation();
  const navigate = useNavigate();
  const withoutBR =
    new URLSearchParams(location.search).get("br") === "missing";
  const setWithoutBR = (enabled) =>
    navigate(enabled ? "?br=missing" : location.pathname, { replace: true });
  const [search, setSearch] = useState("");
  const [listStatus, setListStatus] = useState("loading");
  const loading = listStatus === "loading";
  const [requestedPage, setCurrentPage] = useState(1);
  const [showOnlyNameless, setShowOnlyNameless] = useState(false);
  const [showOnlyDuplicates, setShowOnlyDuplicates] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [editedCode, setEditedCode] = useState("");
  const [editedName, setEditedName] = useState("");

  // Delete states
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const itemsPerPage = 10;

  useEffect(() => {
    if (!loading) return;

    let active = true;
    const loadCourses = async () => {
      try {
        const data = await fetchCourses();
        if (!active) return;
        setCourses(data);
        setListStatus("ready");
      } catch {
        if (active) setListStatus("error");
      }
    };
    loadCourses();
    return () => {
      active = false;
    };
  }, [loading]);

  const startEdit = (course) => {
    setEditError("");
    setEditingCourse(course);
    setEditedCode(course.code);
    setEditedName(course.name);
  };
  const cancelEdit = () => {
    setEditingCourse(null);
    setEditedCode("");
    setEditedName("");
  };

  const saveEdit = async () => {
    if (!editingCourse || saving) return;
    const code = editedCode.trim().toUpperCase(),
      name = editedName.trim();
    if (!code || !name) {
      setEditError("Enter a course code and name.");
      return;
    }
    setSaving(true);
    setEditError("");
    try {
      const updated = await updateCourseName(editingCourse.code, name, code);
      if (!updated?.code) throw new Error();
      if (duplicates.has(normalize(editingCourse.code)))
        setListStatus("loading");
      else
        setCourses((rows) =>
          rows.map((c) =>
            c === editingCourse
              ? { ...c, code: updated.code, name: updated.name }
              : c,
          ),
        );
      cancelEdit();
      toast.success(updated.code + " updated.");
    } catch {
      setEditError("Couldn’t save. Check the code and name, then try again.");
    } finally {
      setSaving(false);
    }
  };
  const deleted = ({ affectedUsers }) => {
    if (duplicates.has(normalize(courseToDelete.code)))
      setListStatus("loading");
    else setCourses((rows) => rows.filter((c) => c !== courseToDelete));
    toast.success(
      courseToDelete.code +
        " deleted." +
        (Number.isInteger(affectedUsers)
          ? " " +
            affectedUsers +
            (affectedUsers === 1 ? " user updated." : " users updated.")
          : ""),
    );
    setCourseToDelete(null);
  };

  const term = search.trim().toLowerCase();
  const filtered = courses.filter(
    ({ code, name }) =>
      (normalize(code).includes(normalize(term)) ||
        name.toLowerCase().includes(term)) &&
      (!withoutBR || !missing || missing.has(normalize(code))) &&
      (!showOnlyNameless || name === "Name Unavailable" || !name.trim()) &&
      (!showOnlyDuplicates || duplicates.has(normalize(code))),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const page = Math.min(pages, requestedPage);
  const start = (page - 1) * itemsPerPage;
  const rows = filtered.slice(start, start + itemsPerPage);
  const changePage = (page) => {
    cancelEdit();
    setCurrentPage(page);
  };
  const clear = () => {
    if (withoutBR) setWithoutBR(false);
    setSearch("");
    setShowOnlyDuplicates(false);
    setShowOnlyNameless(false);
    changePage(1);
  };
  const filter = (value, setValue, label) => (
    <Button
      size="sm"
      variant="outline"
      disabled={saving}
      className="max-sm:px-2 border-border font-normal aria-pressed:bg-(--ch-warning-bg) aria-pressed:border-brand aria-pressed:font-bold"
      aria-pressed={value}
      onClick={() => {
        setValue(!value);
        changePage(1);
      }}
    >
      {label}
    </Button>
  );

  return (
    <div className="admin-page">
      <PageHeading
        title="Courses"
        count={listStatus === "ready" ? filtered.length : null}
      >
        <Button
          disabled={listStatus !== "ready" || saving}
          className="max-sm:w-full"
          onClick={() => setShowUploadModal(true)}
        >
          <FiUpload />
          Import CSV
        </Button>
      </PageHeading>
      {loading ? (
        <p role="status">Loading courses…</p>
      ) : listStatus === "error" ? (
        <ListError
          title="Couldn’t load courses"
          onRetry={() => setListStatus("loading")}
        />
      ) : (
        <>
          <FilterBar
            label="Search code or course name"
            value={search}
            onChange={(value) => {
              setSearch(value);
              changePage(1);
            }}
          >
            {filter(
              withoutBR,
              setWithoutBR,
              <>
                Without BR{" "}
                {missing && <Badge variant="warning">{missing.size}</Badge>}
              </>,
            )}
            {filter(
              showOnlyDuplicates,
              setShowOnlyDuplicates,
              "Duplicate code",
            )}
            {filter(showOnlyNameless, setShowOnlyNameless, "Missing name")}
          </FilterBar>
          {failed ? (
            <div
              className="mb-4 flex flex-wrap items-center justify-between p-3 rounded-lg bg-(--ch-warning-bg) text-warning"
              role="alert"
            >
              BR coverage unavailable. Showing courses without the BR filter.
              <Button size="sm" variant="outline" onClick={retry}>
                Retry
              </Button>
            </div>
          ) : (
            withoutBR &&
            courses.length > 0 && (
              <div
                className="mb-4 flex flex-wrap items-center justify-between p-3 rounded-lg bg-(--ch-warning-bg) text-warning"
                role="status"
              >
                {missing
                  ? "No active BR has a verified current or past registration in these courses."
                  : "Checking BR coverage…"}
                {missing && (
                  <Link
                    to="/admin/students?br=only"
                    className="font-bold hover:underline py-2"
                  >
                    Manage BRs →
                  </Link>
                )}
              </div>
            )
          )}
          {withoutBR &&
          !missing &&
          !failed &&
          courses.length > 0 ? null : !rows.length ? (
            <EmptyState title="No matching courses">
              <p>Try a shorter search or remove a filter.</p>
              <Button variant="outline" onClick={clear}>
                Clear filters
              </Button>
            </EmptyState>
          ) : (
            <>
              <Table className="directory">
                <thead>
                  <tr>
                    <th className="w-[14%]">Code</th>
                    <th>Course name</th>
                    <th className="w-[10%]">Folders</th>
                    <th className="w-[16%]">BR coverage</th>
                    <th className="w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((course) => {
                    const { code, name } = course;
                    const editing = editingCourse === course;
                    const count = course.children?.length ?? 0;
                    return (
                      <tr
                        key={course._id || code}
                        className={editing ? "editing" : ""}
                        onKeyDown={(e) => {
                          if (!editing || saving || e.nativeEvent.isComposing)
                            return;
                          if (e.key === "Escape") cancelEdit();
                          if (e.key === "Enter" && e.target.tagName === "INPUT")
                            saveEdit();
                        }}
                      >
                        <td>
                          {editing ? (
                            <label className="block font-bold text-sm">
                              Code
                              <Input
                                className="mt-1 font-normal"
                                aria-label="Code"
                                autoFocus
                                disabled={saving}
                                value={editedCode}
                                onChange={(e) => setEditedCode(e.target.value)}
                              />
                            </label>
                          ) : (
                            <Link
                              className="font-bold hover:underline"
                              to={`/admin/courses/${encodeURIComponent(code)}`}
                            >
                              {code}
                            </Link>
                          )}
                          {duplicates.has(normalize(code)) && (
                            <Badge variant="warning">Duplicate</Badge>
                          )}
                        </td>
                        <td className="wide">
                          {editing ? (
                            <>
                              <label className="block font-bold text-sm">
                                Course name
                                <Input
                                  className="mt-1 font-normal"
                                  aria-label="Course name"
                                  disabled={saving}
                                  value={editedName}
                                  onChange={(e) =>
                                    setEditedName(e.target.value)
                                  }
                                />
                              </label>
                              {editError && (
                                <p
                                  className="text-sm text-danger mt-1"
                                  role="alert"
                                >
                                  {editError}
                                </p>
                              )}
                            </>
                          ) : (
                            name
                          )}
                        </td>
                        <td className="wide folder-count">
                          {count}
                          <span className="min-[901px]:hidden">
                            {" "}
                            {count === 1 ? "folder" : "folders"}
                          </span>
                        </td>
                        <td className="status">
                          {failed ? (
                            "Unknown"
                          ) : !missing ? (
                            "Checking…"
                          ) : missing.has(normalize(code)) ? (
                            <Badge variant="warning">No BR</Badge>
                          ) : (
                            "Covered"
                          )}
                        </td>
                        <td>
                          <div className="flex justify-end">
                            {editing ? (
                              <>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  disabled={saving}
                                  title="Save changes"
                                  onClick={saveEdit}
                                >
                                  <FiCheck />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  disabled={saving}
                                  title="Cancel edit"
                                  onClick={cancelEdit}
                                >
                                  <FiX />
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={saving}
                                  title={`Edit ${code}`}
                                  onClick={() => startEdit(course)}
                                >
                                  <FiEdit2 />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={saving}
                                  title={`Delete ${code}`}
                                  className="text-danger"
                                  onClick={() => setCourseToDelete(course)}
                                >
                                  <FiTrash2 />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              <div className="mt-3 flex justify-between flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span role="status">
                  {start + 1}–{start + rows.length} of {filtered.length} courses
                </span>
                {pages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving || page === 1}
                      onClick={() => changePage(page - 1)}
                    >
                      Previous
                    </Button>
                    <span>
                      {page} / {pages}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving || page === pages}
                      onClick={() => changePage(page + 1)}
                    >
                      Next
                    </Button>
                  </div>
                )}
                {withoutBR || term || showOnlyDuplicates || showOnlyNameless ? (
                  <Button size="sm" variant="link" onClick={clear}>
                    Clear filters
                  </Button>
                ) : (
                  <Link
                    className="font-bold hover:underline"
                    to="/admin/course-linking"
                  >
                    Link course codes →
                  </Link>
                )}
              </div>
            </>
          )}
        </>
      )}
      {showUploadModal && (
        <CourseImport
          courses={courses}
          onClose={() => setShowUploadModal(false)}
          onSync={() => setListStatus("loading")}
        />
      )}
      {courseToDelete && (
        <ConfirmDialog
          title={`Delete ${courseToDelete.code}?`}
          confirm="Delete course"
          onConfirm={() => deleteCourse(courseToDelete.code)}
          onCancel={() => setCourseToDelete(null)}
          onSuccess={deleted}
          failure="Couldn’t delete this course. Try again."
        >
          <p>
            <strong>{courseToDelete.code}</strong> {courseToDelete.name}
          </p>
          <p className="mt-3">
            This removes the course from all users and permanently deletes all
            course data. This cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Courses;
