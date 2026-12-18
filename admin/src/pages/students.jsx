import {
  PageHeading,
  FilterBar,
  ModeSwitch,
  EmptyState,
} from "@/components/ui/page";
import { Table } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  fetchStudents,
  fetchStudentCourses,
  refreshStudentCourses,
  deleteStudent,
  refreshRegistrations,
} from "@/apis/student";
import { deleteBR } from "@/apis/br";
import { ListError } from "@/components/ui/list-error";
import { ConfirmDialog } from "@/components/ui/modal";
import AddBRs from "../components/add-brs";
import { FiPlus, FiChevronDown, FiX } from "react-icons/fi";
import { toast } from "../feedback";
function CurrentCourses({ id }) {
  const [courses, setCourses] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchStudentCourses(id, controller.signal)
      .then(setCourses)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id]);
  if (failed) return <span role="alert">Couldn't load courses.</span>;
  if (!courses) return <span role="status">Loading courses…</span>;
  return courses.length
    ? courses.map(({ code }, i) => (
        <Badge
          variant="outline"
          className="bg-background font-normal"
          key={code + i}
        >
          {code}
        </Badge>
      ))
    : "None";
}

function StudentRow({ student, open, toggle, confirm }) {
  const {
    _id: id,
    rollNumber,
    name,
    degree,
    semester,
    email,
    department,
    isBR,
  } = student;
  const pending = rollNumber === "PENDING";
  const identity = pending ? email : `${name} (${rollNumber})`;
  const action = (type, label) =>
    confirm({ type, id, email, label: identity, action: label });
  const programme = pending
    ? "Pending"
    : `${degree || "-"} · Sem ${semester ?? "-"}`;
  return (
    <>
      <tr>
        <td>
          <button
            type="button"
            aria-expanded={open}
            onClick={toggle}
            className="cursor-pointer font-bold text-left hover:underline"
          >
            {name}
          </button>
          <span className="text-sm text-muted-foreground block">
            {pending ? email : rollNumber}
          </span>
        </td>
        <td className="max-[959px]:hidden">{email}</td>
        <td className="max-[1100px]:hidden">{programme}</td>
        <td className="status">
          {isBR ? <Badge variant="warning">BR</Badge> : "Student"}
        </td>
        <td>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Details for ${identity}`}
            aria-expanded={open}
            onClick={toggle}
          >
            {open ? <FiX /> : <FiChevronDown />}
          </Button>
        </td>
      </tr>
      {open && (
        <tr className="detail">
          <td colSpan={5} className="bg-muted">
            <div className="space-y-4 p-3 text-left">
              <dl className="flex flex-wrap gap-y-3 gap-x-8 max-md:flex-col">
                {Object.entries({
                  Department: department,
                  Programme: programme,
                  Email: email,
                  [pending ? "BR record" : "Student ID"]: id,
                }).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd>{value || "-"}</dd>
                  </div>
                ))}
              </dl>
              {!pending && (
                <div>
                  <strong>Current courses</strong>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <CurrentCourses id={id} />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {!pending && (
                  <Button
                    variant="outline"
                    onClick={() => action("refresh", "Refresh lists")}
                  >
                    Refresh lists
                  </Button>
                )}
                {isBR && (
                  <Button
                    variant="outline"
                    className="text-danger"
                    onClick={() => action("removeBR", "Remove BR")}
                  >
                    Remove BR
                  </Button>
                )}
                {!pending && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger"
                    onClick={() => action("delete", "Delete student")}
                  >
                    Delete student
                  </Button>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function Students() {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const showBROnly = new URLSearchParams(location.search).get("br") === "only";
  const [showAddModal, setShowAddModal] = useState(false);

  const [rowConfirm, setRowConfirm] = useState(null);

  const [showSyncConfirm, setShowSyncConfirm] = useState(false);
  const [page, setPage] = useState(1);
  const query = searchQuery.trim();
  const loadStudents = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        const request = { query, showBROnly, revision, page };
        try {
          const data = await fetchStudents({ ...request, signal });
          if (signal.aborted) return;
          // A deletion can leave the last page empty
          if (page > Math.max(1, data.pageCount))
            setPage(Math.max(1, data.pageCount));
          else setResult({ ...request, ...data });
        } catch {
          if (!signal.aborted) setResult({ ...request, error: true });
        }
      },
      query && page === 1 ? 300 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, showBROnly, revision, page]);

  const isLoading =
    result?.query !== query ||
    result.showBROnly !== showBROnly ||
    result.revision !== revision ||
    result.page !== page;
  const searching = isLoading && !!query;
  const error = result?.error;
  const term = query;
  const students = result?.students ?? [];

  const handleToggleExpand = (id) =>
    setExpandedId((prev) => (prev === id ? null : id));

  const complete = (message) => {
    setRowConfirm(null);
    setShowSyncConfirm(false);
    loadStudents();
    toast.success(message);
  };
  return (
    <div className="admin-page">
      <PageHeading
        title="Students"
        count={!isLoading && !error ? result.total : null}
      >
        <Button className="max-sm:w-full" onClick={() => setShowAddModal(true)}>
          <FiPlus /> Add BRs
        </Button>
      </PageHeading>
      <FilterBar
        label={
          showBROnly
            ? "Search name, roll number or email"
            : "Search name or roll number"
        }
        value={searchQuery}
        onChange={(value) => {
          setExpandedId(null);
          setPage(1);
          setSearchQuery(value);
        }}
      >
        <ModeSwitch
          value={showBROnly}
          options={[
            [false, "All students"],
            [true, "BRs only"],
          ]}
          onChange={(br) => {
            navigate(br ? "/admin/students?br=only" : "/admin/students", {
              replace: true,
            });
            setPage(1);
            setSearchQuery("");
            setExpandedId(null);
          }}
        />
      </FilterBar>
      {isLoading ? (
        <p role="status">{searching ? "Searching…" : "Loading students…"}</p>
      ) : error ? (
        <ListError title="Couldn't load students" onRetry={loadStudents} />
      ) : !students.length ? (
        <EmptyState
          title={
            term
              ? "No matches"
              : showBROnly
                ? "No branch representatives"
                : "No registered students"
          }
        >
          {term && (
            <Button variant="outline" onClick={() => setSearchQuery("")}>
              Clear search
            </Button>
          )}
        </EmptyState>
      ) : (
        <Table className="directory">
          <thead>
            <tr>
              <th className="w-[27%]">Student</th>
              <th className="max-[959px]:hidden">Email</th>
              <th className="w-[18%] max-[1100px]:hidden">Programme</th>
              <th className="w-[14%]">Role</th>
              <th className="w-[86px]">Details</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <StudentRow
                key={student._id}
                student={student}
                open={expandedId === student._id}
                toggle={() => handleToggleExpand(student._id)}
                confirm={setRowConfirm}
              />
            ))}
          </tbody>
        </Table>
      )}
      {!isLoading && !error && result.pageCount > 1 && (
        <nav
          className="mt-4 flex items-center justify-center gap-3"
          aria-label="Student pages"
        >
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {result.pageCount}
          </span>
          <Button
            variant="outline"
            disabled={page === result.pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
      <div className="mt-6 flex items-center flex-wrap justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          Current term · All students
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setShowSyncConfirm(true)}
        >
          Refresh registrations
        </Button>
      </div>

      {rowConfirm && (
        <ConfirmDialog
          title={rowConfirm.action + "?"}
          confirm={rowConfirm.action}
          onConfirm={() =>
            rowConfirm.type === "delete"
              ? deleteStudent(rowConfirm.id)
              : rowConfirm.type === "removeBR"
                ? deleteBR(rowConfirm.email)
                : refreshStudentCourses(rowConfirm.id)
          }
          onSuccess={() =>
            complete(
              rowConfirm.type === "delete"
                ? "Student deleted."
                : rowConfirm.type === "removeBR"
                  ? "BR access removed."
                  : "Refresh requested.",
            )
          }
          failure="Couldn't update this student. Try again."
          onCancel={() => setRowConfirm(null)}
        >
          {rowConfirm.type === "delete"
            ? `Delete ${rowConfirm.label}? This permanently removes their profile, signs them out and removes BR access. Approved files stay available. They can sign in again as a student.`
            : rowConfirm.type === "removeBR"
              ? `Remove BR privileges from ${rowConfirm.label}? This may leave current or past courses without BR coverage.`
              : `Refresh lists for ${rowConfirm.label}? Their lists will reload from the latest available records on their next visit.`}
        </ConfirmDialog>
      )}
      {showSyncConfirm && (
        <ConfirmDialog
          title="Refresh current registrations?"
          confirm="Refresh now"
          onConfirm={refreshRegistrations}
          onSuccess={({ students, updated, verifiedAt }) =>
            complete(
              `Verified ${students} registrations at ${new Date(verifiedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. Updated ${updated} student lists.`,
            )
          }
          onCancel={() => setShowSyncConfirm(false)}
          failure="Refresh incomplete. Check the source and retry."
        >
          This checks the academic portal for all students. Confirmed changes
          update current course access. Previous semesters and active sessions
          are preserved.
        </ConfirmDialog>
      )}

      {showAddModal && (
        <AddBRs
          onSuccess={loadStudents}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}
