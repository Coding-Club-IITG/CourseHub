import Loader from "../../../ui/loader";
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
import { useState, useEffect, useRef } from "react";
import {
  fetchStudents,
  fetchStudentCourses,
  refreshStudentCourses,
  deleteStudent,
} from "@/apis/student";
import { deleteBR } from "@/apis/br";
import { ListError } from "@/components/ui/list-error";
import { ConfirmDialog } from "@/components/ui/modal";
import AddBRs from "../components/add-brs";
import { FiPlus, FiChevronDown, FiX, FiAlertTriangle } from "react-icons/fi";
import { toast } from "../feedback";

const warning =
  "This BR is missing from IITG’s roster. Their course list is unchanged.";

function MissingBR() {
  const tip = useRef(null);
  const show = (event) => {
    const button = event.currentTarget.getBoundingClientRect();
    const box = tip.current;
    box.showPopover();
    box.style.left = Math.max(8, button.right - box.offsetWidth) + "px";
    box.style.top =
      (button.bottom + box.offsetHeight + 12 > window.innerHeight
        ? button.top - box.offsetHeight - 6
        : button.bottom + 6) + "px";
  };
  const hide = () => tip.current.hidePopover();
  return (
    <>
      <Badge asChild variant="warning">
        <button
          type="button"
          aria-label={warning}
          className="cursor-help"
          onMouseEnter={show}
          onMouseLeave={hide}
          onFocus={show}
          onBlur={hide}
          onClick={show}
        >
          BR <FiAlertTriangle aria-hidden />
        </button>
      </Badge>
      <span
        ref={tip}
        role="tooltip"
        popover="auto"
        className="fixed inset-auto m-0 w-60 max-w-[70vw] rounded-md border bg-background p-2 text-left text-sm text-foreground shadow-md"
      >
        {warning}
      </span>
    </>
  );
}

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
  if (!courses) return <Loader text="Loading courses…" />;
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

function StudentRow({ student, open, toggle, confirm, registrationSync }) {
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
  const refreshLabel = registrationSync
    ? "Refresh registrations"
    : "Refresh lists";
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
          {!isBR ? (
            "Student"
          ) : student.missingRegistration && !pending ? (
            <MissingBR />
          ) : (
            <Badge variant="warning">BR</Badge>
          )}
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
                    <CurrentCourses key={student.revision} id={id} />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {!pending && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      action(
                        registrationSync ? "registrations" : "refresh",
                        refreshLabel,
                      )
                    }
                  >
                    {refreshLabel}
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

  const registrations = rowConfirm?.type === "registrations";
  const complete = (response) => {
    setRowConfirm(null);
    if (registrations) {
      const { missing, added, dropped } = response;
      setResult((current) => ({
        ...current,
        students: current.students.map((student) =>
          student._id === rowConfirm.id
            ? {
                ...student,
                missingRegistration: missing,
                revision: (student.revision ?? 0) + 1,
              }
            : student,
        ),
      }));
      toast.success(
        missing
          ? "Course list unchanged."
          : added || dropped
            ? `Registrations refreshed. ${added} added, ${dropped} dropped.`
            : "Registrations are up to date.",
      );
      return;
    }
    loadStudents();
    toast.success(
      rowConfirm.type === "delete"
        ? "Student deleted."
        : rowConfirm.type === "removeBR"
          ? "BR access removed."
          : "Course lists will refresh on next visit.",
    );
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
        <Loader text={searching ? "Searching…" : "Loading students…"} />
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
                registrationSync={result.registrationSync}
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
      {rowConfirm && (
        <ConfirmDialog
          title={rowConfirm.action + "?"}
          confirm={rowConfirm.action}
          onConfirm={() =>
            rowConfirm.type === "delete"
              ? deleteStudent(rowConfirm.id)
              : rowConfirm.type === "removeBR"
                ? deleteBR(rowConfirm.email)
                : refreshStudentCourses(rowConfirm.id, registrations)
          }
          onSuccess={complete}
          failure={
            registrations
              ? "Couldn’t refresh registrations. Try again."
              : "Couldn't update this student. Try again."
          }
          onCancel={() => setRowConfirm(null)}
        >
          {rowConfirm.type === "delete"
            ? `Delete ${rowConfirm.label}? This permanently removes their profile, signs them out and removes BR access. Approved files stay available. They can sign in again as a student.`
            : rowConfirm.type === "removeBR"
              ? `Remove BR privileges from ${rowConfirm.label}? This may leave current or past courses without BR coverage.`
              : registrations
                ? `Update this semester’s courses for ${rowConfirm.label} using IITG’s registration records?`
                : `Refresh lists for ${rowConfirm.label}? Their lists will reload from the latest available records on their next visit.`}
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
