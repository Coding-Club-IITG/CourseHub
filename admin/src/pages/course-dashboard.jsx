import Loader from "../../../ui/loader";
import { ConfirmDialog } from "@/components/ui/modal";
import { toast } from "../feedback";
import { ListError } from "@/components/ui/list-error";
import ContributionReviews from "@/components/contribution-reviews";
import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useDeletion, removalMessage } from "../../../ui/deletion";
import { API_BASE_URL } from "@/apis/server";
import { fetchCourseDashboardData } from "@/apis/courses";
import {
  FiFolder,
  FiFile,
  FiTrash2,
  FiChevronRight,
  FiChevronDown,
} from "react-icons/fi";
import { PageHeading, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { visibleFilename } from "../../../ui/filename";

function count(n, label) {
  return `${n} ${label}${n === 1 ? "" : "s"}`;
}

function CourseTree({
  nodes,
  expanded,
  toggle,
  onDelete,
  path,
  branch = "",
  depth = 0,
}) {
  return (
    <ul>
      {nodes.map((node) => {
        const folder = Array.isArray(node.children);
        const size = node.children?.length;
        const label = folder ? node.name : visibleFilename(node);
        const key = branch + node._id;
        const fullPath = path + " / " + label;
        const open = expanded.has(key);
        const type = folder ? "folder" : "file";
        return (
          <li key={key}>
            <div
              className="flex items-center gap-2 border-t pr-2 sm:pr-4 py-1 hover:bg-muted"
              style={{ paddingLeft: `min(16%, ${14 + depth * 16}px)` }}
            >
              {size > 0 ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={(open ? "Collapse " : "Expand ") + label}
                  onClick={() => toggle(key)}
                  className="flex items-center gap-2 min-h-11 text-left grow min-w-0 cursor-pointer font-bold"
                >
                  {open ? (
                    <FiChevronDown className="shrink-0" />
                  ) : (
                    <FiChevronRight className="shrink-0" />
                  )}
                  <FiFolder className="shrink-0" />
                  <span>{label}</span>
                </button>
              ) : (
                <span className="flex items-center gap-2 min-h-11 grow min-w-0 text-muted-foreground">
                  {folder ? (
                    <FiFolder className="shrink-0" />
                  ) : (
                    <FiFile className="shrink-0" />
                  )}
                  {label}
                </span>
              )}
              {folder && (
                <span className="text-muted-foreground text-sm shrink-0">
                  {size
                    ? count(size, node.childType === "File" ? "file" : "folder")
                    : "Empty"}
                </span>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${label}`}
                className="text-danger"
                onClick={() => onDelete({ type, id: node._id, path: fullPath })}
              >
                <FiTrash2 />
              </Button>
            </div>
            {!!size && open && (
              <CourseTree
                nodes={node.children}
                expanded={expanded}
                toggle={toggle}
                onDelete={onDelete}
                path={fullPath}
                branch={key + "/"}
                depth={depth + 1}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function CourseDashboard() {
  const { code } = useParams();
  return <CourseContent key={code} code={code} />;
}
function CourseContent({ code }) {
  const [opened, setOpened] = useState(null);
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
  const deletion = useDeletion(
    API_BASE_URL + "api/admin",
    target?.type,
    target?.id,
  );
  if (loading)
    return (
      <div className="admin-page">
        <Loader text="Loading course…" />
      </div>
    );
  if (result.error)
    return (
      <div className="admin-page">
        <ListError
          title="Couldn't load the course dashboard"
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

  const years = [...(data.course.children ?? [])].sort((a, b) =>
    b.name.localeCompare(a.name, undefined, { numeric: true }),
  );
  const expanded =
    opened ?? new Set(years[0]?.children?.length ? [years[0]._id] : []);
  function toggle(key) {
    const next = new Set(expanded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpened(next);
  }
  const pending = pendingContributions.length;
  return (
    <div className="admin-page wrap-anywhere">
      <Link
        to="/admin/courses"
        className="inline-block font-bold mb-4 hover:underline"
      >
        ← Courses
      </Link>
      <PageHeading title={data.course.code} description={data.course.name}>
        {pending > 0 && (
          <Button asChild>
            <a href="#reviews">Review {count(pending, "submission")}</a>
          </Button>
        )}
      </PageHeading>
      <div className="flex flex-wrap gap-x-6 gap-y-2 mb-6">
        <span>
          <strong>{studentCount}</strong> registered{" "}
          {studentCount === 1 ? "student" : "students"}
        </span>
        <span>
          <strong>{verifiedFilesCount}</strong> published{" "}
          {verifiedFilesCount === 1 ? "file" : "files"} in submissions
        </span>
      </div>
      <section className="rounded-xl border overflow-hidden">
        <header className="px-4 sm:px-5 py-3 flex flex-wrap justify-between items-center gap-2">
          <h2 className="font-bold text-xl">Course content</h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={!expanded.size}
            onClick={() => setOpened(new Set())}
          >
            Collapse all
          </Button>
        </header>
        {years.length ? (
          <CourseTree
            nodes={years}
            expanded={expanded}
            toggle={toggle}
            path={data.course.code}
            onDelete={setTarget}
          />
        ) : (
          <EmptyState title="No folders or files yet" />
        )}
      </section>
      <section id="reviews" className="mt-6 scroll-mt-24" tabIndex={-1}>
        {pending ? (
          <ContributionReviews
            contributions={pendingContributions}
            onReviewed={loadData}
          />
        ) : (
          <EmptyState title="All caught up">
            New submissions will appear here for review.
          </EmptyState>
        )}
      </section>
      {target && (
        <ConfirmDialog
          title={"Delete " + target.type + "?"}
          confirm={"Delete " + target.type}
          onCancel={() => setTarget(null)}
          onConfirm={deletion.remove}
          disabled={!deletion.ready}
          onSuccess={(result) => {
            setTarget(null);
            loadData();
            toast.success(removalMessage(result, "Item"));
          }}
          failure="Couldn't delete this item. Close and review it again."
        >
          <p className="font-bold text-foreground mb-2">{target.path}</p>
          {deletion.description}
        </ConfirmDialog>
      )}
    </div>
  );
}
