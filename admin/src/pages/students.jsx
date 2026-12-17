import React, { useState, useEffect } from "react";
import {
  fetchStudents,
  searchStudents,
  refreshStudentCourses,
  deleteStudent,
  semesterReset,
} from "@/apis/student";
import { deleteBR } from "@/apis/br";
import { ListError } from "@/components/ui/list-error";
import { ConfirmDialog } from "@/components/ui/modal";
import AddBRs from "../components/add-brs";
import {
  FaRedo,
  FaSearch,
  FaSync,
  FaTrash,
  FaChevronDown,
  FaChevronUp,
  FaPlus,
  FaUserGraduate,
  FaUsers,
} from "react-icons/fa";
import { toast } from "../feedback";

const studentActions = [
  {
    type: "removeBR",
    label: "Remove BR",
    color: "text-red-600 hover:bg-red-50",
  },
  {
    type: "refresh",
    label: "Reset courses",
    icon: <FaSync />,
    color: "text-blue-600 hover:bg-blue-50",
  },
  {
    type: "delete",
    label: "Delete student",
    icon: <FaTrash />,
    color: "text-red-500 hover:bg-red-50",
  },
];
export default function Students() {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [showBROnly, setShowBROnly] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const [rowConfirm, setRowConfirm] = useState(null);

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  // BR searches include pending registrations and stay local to the BR list.
  const query = showBROnly ? "" : searchQuery.trim();
  const loadStudents = () => setRevision((value) => value + 1);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        const request = { query, showBROnly, revision };
        try {
          const { students } = query
            ? await searchStudents(query)
            : await fetchStudents(showBROnly);
          if (active) setResult({ ...request, students });
        } catch {
          if (active) setResult({ ...request, error: true });
        }
      },
      query ? 500 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, showBROnly, revision]);

  const isLoading =
    result?.query !== query ||
    result.showBROnly !== showBROnly ||
    result.revision !== revision;
  const searching = isLoading && !!query;
  const error = result?.error;
  const rows = result?.students ?? [];
  const term = searchQuery.trim().toLowerCase();
  const students =
    showBROnly && term
      ? rows.filter((br) =>
          [br.email, br.name, br.rollNumber].some((value) =>
            String(value ?? "")
              .toLowerCase()
              .includes(term),
          ),
        )
      : rows;

  const handleToggleExpand = (id) =>
    setExpandedId((prev) => (prev === id ? null : id));

  const complete = (message) => {
    setRowConfirm(null);
    setShowResetConfirm(false);
    loadStudents();
    toast.success(message);
  };
  return (
    <div className="p-3 sm:p-6 space-y-6">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200/60 p-3 sm:p-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Students</h1>
            <p className="text-gray-500 mt-1 text-sm">
              View and manage all registered students
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {showBROnly && (
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-sm font-medium rounded-xl shadow-md hover:from-blue-700 hover:to-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-300 transition-all"
              >
                <FaPlus className="h-3.5 w-3.5" />
                Add BRs
              </button>
            )}
            <button
              onClick={() => setShowResetConfirm(true)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl transition-all"
            >
              <FaRedo className="h-3.5 w-3.5" />
              Semester Reset
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name or roll number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full lg:w-72 pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-all placeholder:text-gray-400"
            />
            {searching && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin rounded-full h-3.5 w-3.5 border-2 border-blue-500 border-t-transparent" />
            )}
          </div>

          {/* All Students / BRs Only toggle */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => setShowBROnly(false)}
              className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                !showBROnly
                  ? "bg-white text-blue-700 shadow-sm border border-gray-200/80"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <FaUserGraduate className="h-3.5 w-3.5" />
              All Students
            </button>
            <button
              onClick={() => setShowBROnly(true)}
              className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                showBROnly
                  ? "bg-white text-blue-700 shadow-sm border border-gray-200/80"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <FaUsers className="h-3.5 w-3.5" />
              BRs Only
            </button>
          </div>
        </div>
      </div>

      {/* Table card */}
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200/60 p-3 sm:p-6">
        <div className="flex flex-wrap items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-800">
            {showBROnly ? "Branch Representatives" : "Student Table"}
          </h2>
          {!isLoading && !error && (
            <span className="text-xs text-gray-400">
              {students.length} result{students.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-16 text-gray-400 text-sm gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent" />
            {searching ? "Searching..." : "Loading..."}
          </div>
        )}
        {!isLoading && error && (
          <ListError
            title={
              showBROnly
                ? "Couldn’t load branch representatives"
                : "Couldn’t load students"
            }
            onRetry={loadStudents}
          />
        )}
        {!isLoading && !error && students.length === 0 && (
          <div className="text-center py-16 text-gray-400 text-sm">
            {showBROnly
              ? "No branch representatives found."
              : "No students found."}
          </div>
        )}

        {!isLoading && !error && students.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full wrap-anywhere divide-y divide-gray-100">
              <thead>
                <tr className="bg-gray-50/80">
                  <th className="w-full xl:w-auto py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <span className="xl:hidden">Student</span>
                    <span className="hidden xl:inline">Roll Number</span>
                  </th>
                  <th className="hidden xl:table-cell py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Name
                  </th>
                  <th className="hidden xl:table-cell py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Email
                  </th>
                  <th className="hidden xl:table-cell py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Degree
                  </th>
                  <th className="hidden xl:table-cell py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Semester
                  </th>
                  <th className="hidden xl:table-cell py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Actions
                  </th>
                  <th className="w-14"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {students.map((student) => {
                  const isExpanded = expandedId === student._id;
                  const identity =
                    student.name + " (" + student.rollNumber + ")";
                  const actions = (
                    <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
                      {studentActions
                        .filter(({ type }) =>
                          type === "removeBR"
                            ? showBROnly && student.isBR
                            : student.rollNumber !== "PENDING",
                        )
                        .map(({ type, label, icon, color }) => (
                          <button
                            key={type}
                            title={label}
                            aria-label={label + " for " + identity}
                            onClick={() =>
                              setRowConfirm({
                                type,
                                id: student._id,
                                label: identity,
                                email: student.email,
                                action: label,
                              })
                            }

                            className={`inline-flex items-center gap-2 min-h-11 xl:min-h-0 p-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed ${color}`}
                          >
                            {icon}
                            <span className={icon ? "xl:sr-only" : ""}>
                              {label}
                            </span>
                          </button>
                        ))}
                    </div>
                  );
                  return (
                    <React.Fragment key={student._id}>
                      <tr
                        className={`transition-colors ${isExpanded ? "bg-blue-50/40" : "hover:bg-gray-50/60"}`}
                      >
                        <td className="py-3.5 px-4 text-sm font-medium text-gray-900">
                          <span className="block xl:hidden">
                            {student.name}
                          </span>
                          {student.rollNumber}
                        </td>
                        <td className="hidden xl:table-cell py-3.5 px-4 text-sm text-gray-700">
                          {student.name}
                        </td>
                        <td className="hidden xl:table-cell py-3.5 px-4 text-sm text-gray-500">
                          {student.email}
                        </td>
                        <td className="hidden xl:table-cell py-3.5 px-4 text-sm text-gray-500">
                          {student.degree}
                        </td>
                        <td className="hidden xl:table-cell py-3.5 px-4 text-sm text-gray-500">
                          {student.semester}
                        </td>
                        <td className="hidden xl:table-cell py-3.5 px-4">
                          {actions}
                        </td>
                        <td>
                          <button
                            aria-label={`Details for ${identity}`}
                            aria-expanded={isExpanded}
                            onClick={() => handleToggleExpand(student._id)}
                            className="flex items-center justify-center size-11 text-gray-500 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                          >
                            {isExpanded ? (
                              <FaChevronUp className="h-3 w-3" />
                            ) : (
                              <FaChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-blue-50/30">
                          <td colSpan={7} className="px-3 sm:px-6 py-4">
                            <div className="xl:hidden text-sm mb-3">
                              <p>{student.email}</p>
                              <p>
                                {student.degree} · Semester {student.semester}
                              </p>
                              {actions}
                            </div>
                            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 text-sm mb-3">
                              <div>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">
                                  Department
                                </p>
                                <p className="text-gray-700">
                                  {student.department}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">
                                  BR Status
                                </p>
                                <span
                                  className={`inline-block text-xs px-2 py-0.5 rounded-md font-medium ${student.isBR ? "bg-green-100 text-green-700 border border-green-200" : "bg-gray-100 text-gray-500 border border-gray-200"}`}
                                >
                                  {student.isBR
                                    ? "Branch Rep"
                                    : "Regular Student"}
                                </span>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">
                                  Courses Enrolled
                                </p>
                                <p className="text-gray-700">
                                  {student.courses?.length || 0}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">
                                  Student ID
                                </p>
                                <p className="text-gray-700 font-mono text-xs">
                                  {student._id}
                                </p>
                              </div>
                            </div>
                            {student.courses?.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1.5">
                                  Current Courses
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {student.courses.map((course, idx) => (
                                    <span
                                      key={idx}
                                      className="text-xs bg-white border border-gray-200 px-2 py-1 rounded-md text-gray-600"
                                    >
                                      {course.code}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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
                  : "Courses reset.",
            )
          }
          failure="Couldn’t update this student. Try again."
          onCancel={() => setRowConfirm(null)}
        >
          {rowConfirm.type === "delete"
            ? `Delete ${rowConfirm.label}? This will permanently remove their student record and cannot be undone.`
            : rowConfirm.type === "removeBR"
              ? `Remove BR privileges from ${rowConfirm.label}? They will remain as a student but lose Branch Representative access. `
              : `Reset courses for ${rowConfirm.label}? Their courses will be re-fetched the next time they log in.`}
        </ConfirmDialog>
      )}
      {showResetConfirm && (
        <ConfirmDialog
          title="Reset courses for all students?"
          confirm="Reset all"
          onConfirm={semesterReset}
          onSuccess={() => complete("Semester reset complete.")}
          onCancel={() => setShowResetConfirm(false)}
          failure="Semester reset failed. Try again."
        >
          This deletes every UserUpdate record and clears every student’s course
          list. Courses will be fetched again on next sign-in. This cannot be
          undone.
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
