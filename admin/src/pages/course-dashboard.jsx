import { ConfirmDialog } from "@/components/ui/modal";
import { toast } from "../feedback";
import { ListError } from "@/components/ui/list-error";
import ContributionReviews from "@/components/contribution-reviews";
import { useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { fetchCourseDashboardData, deleteNode } from "@/apis/courses";
import {
  FiFolder,
  FiFile,
  FiTrash2,
  FiChevronRight,
  FiChevronDown,
  FiUsers,
  FiCheckCircle,
  FiInbox,
} from "react-icons/fi";

function LoadStructure({ node, onDelete, depth = 0 }) {
  const isFolder = node.childType === "Folder" || node.children;
  const nodeType = isFolder ? "folder" : "file";

  const [open, setOpen] = useState(true);
  const hasChildren = isFolder && node.children && node.children.length > 0;

  return (
    <div>
      <div
        className="group flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100"
        style={{ paddingLeft: `min(20%, ${10 + depth * 22}px)` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={(open ? "Collapse " : "Expand ") + node.name}
            className="grid size-8 flex-shrink-0 place-items-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            {open ? <FiChevronDown /> : <FiChevronRight />}
          </button>
        ) : (
          <span className="w-8 flex-shrink-0" />
        )}

        <span
          className={`grid flex-shrink-0 place-items-center text-base ${isFolder ? "text-blue-600" : "text-slate-500"}`}
        >
          {isFolder ? <FiFolder /> : <FiFile />}
        </span>

        <span className="min-w-0 flex-1 wrap-anywhere text-sm text-slate-900">
          {node.name}
        </span>

        <button
          type="button"
          title={`Delete ${node.name}`}
          aria-label={`Delete ${node.name}`}
          onClick={() => onDelete(nodeType, node._id, node.name)}
          className="grid size-10 sm:size-8 flex-shrink-0 place-items-center rounded-md text-red-600 pointer-fine:opacity-0 focus-visible:opacity-100 hover:bg-red-50 group-hover:opacity-100"
        >
          <FiTrash2 />
        </button>
      </div>

      {isFolder &&
        open &&
        node.children?.map((child) => (
          <LoadStructure
            key={child._id}
            node={child}
            onDelete={onDelete}
            depth={depth + 1}
          />
        ))}
    </div>
  );
}

export default function CourseDashboard() {
  const { code } = useParams();

  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const loadData = () => setRevision((v) => v + 1);
  useEffect(() => {
    let active = true;
    fetchCourseDashboardData(code)
      .then((data) => {
        if (
          !data?.course ||
          !Number.isFinite(data.studentCount) ||
          !Array.isArray(data.contributions)
        )
          throw new Error("Invalid dashboard");
        if (active) setResult({ code, revision, data });
      })
      .catch(() => {
        if (active) setResult({ code, revision, error: true });
      });
    return () => {
      active = false;
    };
  }, [code, revision]);
  const loading = result?.code !== code || result.revision !== revision;
  const [target, setTarget] = useState(null);
  const handleDelete = (type, id, name) => setTarget({ type, id, name });
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-3 text-sm text-slate-600">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
        Loading dashboard…
      </div>
    );
  }

  if (result.error)
    return (
      <div className="p-6">
        <ListError
          title="Couldn’t load the course dashboard"
          onRetry={loadData}
        />
      </div>
    );
  const { data } = result;
  const { studentCount, contributions: allContributions } = data;
  const verifiedFilesCount = allContributions.reduce(
    (total, contribution) =>
      total +
      (contribution.files || []).filter((file) => file.isVerified).length,
    0,
  );

  const pendingContributions = allContributions.filter((contribution) =>
    (contribution.files || []).some((file) => !file.isVerified),
  );

  return (
    <div className="min-h-full wrap-anywhere bg-slate-100 text-slate-900">
      <header className="flex items-center gap-4 border-b border-slate-200 bg-white px-3 sm:px-7 py-4">
        <h1 className="text-lg font-bold tracking-tight">
          {data?.course?.code}
          <span className="font-medium text-slate-600">
            {" "}
            · {data?.course?.name}
          </span>
        </h1>
      </header>

      <div className="flex max-w-5xl flex-col gap-6 p-3 sm:p-7">
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-lg bg-blue-50 text-xl text-blue-600">
              <FiUsers />
            </span>
            <div>
              <div className="text-2xl font-bold leading-tight tracking-tight">
                {studentCount}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                Registered students
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-lg bg-green-50 text-xl text-green-600">
              <FiCheckCircle />
            </span>
            <div>
              <div className="text-2xl font-bold leading-tight tracking-tight">
                {verifiedFilesCount}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                Verified contributions
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 text-sm font-semibold">
            <FiFolder className="text-slate-600" /> Course structure
          </div>
          <div className="p-2.5">
            {data?.course?.children?.length ? (
              data.course.children.map((child) => (
                <LoadStructure
                  key={child._id}
                  node={child}
                  onDelete={handleDelete}
                />
              ))
            ) : (
              <div className="px-5 py-9 text-center text-slate-600">
                <span className="mb-2.5 inline-grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-xl text-slate-400">
                  <FiFolder />
                </span>
                <div className="text-sm font-semibold text-slate-900">
                  No folders or files yet
                </div>
                <div className="mt-0.5 text-sm">
                  Course content will appear here once added.
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 text-sm font-semibold">
            <FiInbox className="text-slate-600" /> Pending contributions
            <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {pendingContributions.length}
            </span>
          </div>
          <div className="p-2.5">
            {pendingContributions.length === 0 ? (
              <div className="px-5 py-9 text-center text-slate-600">
                <span className="mb-2.5 inline-grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-xl text-slate-400">
                  <FiCheckCircle />
                </span>
                <div className="text-sm font-semibold text-slate-900">
                  You're all caught up
                </div>
                <div className="mt-0.5 text-sm">
                  New submissions will show up here for review.
                </div>
              </div>
            ) : (
              <ContributionReviews
                contributions={pendingContributions}
                onReviewed={loadData}
              />
            )}
          </div>
        </section>
      </div>
      {target && (
        <ConfirmDialog
          title={"Delete " + target.type + "?"}
          confirm="Delete"
          onCancel={() => setTarget(null)}
          onConfirm={() => deleteNode(target.type, target.id)}
          onSuccess={() => {
            setTarget(null);
            loadData();
            toast.success("Item deleted.");
          }}
          failure="Couldn’t delete this item. Try again."
        >
          Permanently delete “{target.name}”
          {target.type === "folder" ? " and its contents" : ""}? This cannot be
          undone.
        </ConfirmDialog>
      )}
    </div>
  );
}
