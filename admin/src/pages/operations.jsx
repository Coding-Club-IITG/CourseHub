import Loader from "../../../ui/loader";
import { useEffect, useRef, useState } from "react";
import {
  FiChevronDown,
  FiDownload,
  FiFilter,
  FiRefreshCw,
  FiX,
} from "react-icons/fi";
import { PageHeading, FilterBar, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ListError } from "@/components/ui/list-error";
import OperationDetails, { Term, When } from "@/components/operation-details";
import { downloadUrl, readOperations } from "@/apis/operations";
import { ReviewPages } from "../../../ui/review-pages";
import "./operations.css";

function Download({ filters, items }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          toggle.current.focus();
        }
      }}
    >
      <Button
        ref={toggle}
        aria-expanded={open}
        disabled={!items?.length}
        className="max-sm:px-3"
        onClick={() => setOpen(!open)}
      >
        <FiDownload className="max-[360px]:hidden" aria-hidden />
        Download
        <FiChevronDown aria-hidden />
      </Button>
      {open && items?.length > 0 && (
        <form
          method="post"
          target="_blank"
          rel="noopener"
          action={downloadUrl}
          className="operation-download"
          onSubmit={() => {
            setTimeout(() => {
              setOpen(false);
              toggle.current?.focus();
            }, 0);
          }}
        >
          <small>Download JSON</small>
          <button
            type="submit"
            name="selection"
            value={JSON.stringify({
              scope: "page",
              filters,
              ids: items.map((r) => r.id),
            })}
          >
            This page
          </button>
          <button
            type="submit"
            name="selection"
            value={JSON.stringify({ scope: "all", filters })}
          >
            All matching operations
          </button>
        </form>
      )}
    </div>
  );
}

const scopes = {
  all: "All names and IDs",
  actor: "Performed by",
  affected: "Affected person",
  material: "File or folder",
};
function Filters({ filters, apply, options }) {
  function submit(e) {
    e.preventDefault();
    apply({
      ...Object.fromEntries(new FormData(e.currentTarget)),
      query: filters.query,
    });
  }
  return (
    <form className="operation-filters" onSubmit={submit}>
      <label>
        Search in
        <select name="scope" defaultValue={filters.scope}>
          {Object.entries(scopes).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Action
        <select name="action" defaultValue={filters.action}>
          <option value="">All actions</option>
          {options.actions.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Role
        <select name="role" defaultValue={filters.role}>
          <option value="">All roles</option>
          <option>Admin</option>
          <option>BR</option>
          <option>Student</option>
          <option>System</option>
        </select>
      </label>
      <label>
        Course code
        <Input
          name="course"
          placeholder="e.g. CS201"
          defaultValue={filters.course}
          maxLength={64}
        />
      </label>
      <label>
        From (IST)
        <Input name="from" type="date" defaultValue={filters.from} />
      </label>
      <label>
        To (IST)
        <Input name="to" type="date" defaultValue={filters.to} />
      </label>
      <label>
        Semester
        <select name="term" defaultValue={filters.term}>
          <option value="">All semesters</option>
          {options.terms.map((term) => (
            <option key={term} value={term}>
              <Term id={term} />
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2 justify-end items-end">
        <Button
          type="button"
          variant="ghost"
          onClick={() => apply({ query: "" })}
        >
          Reset
        </Button>
        <Button>Apply</Button>
      </div>
    </form>
  );
}

function summary(row) {
  const { counts: c = {}, action, fields } = row;
  if (
    !row.completed ||
    c.failed ||
    (c.skipped && action !== "Courses imported")
  )
    return <Badge variant="warning">Partial</Badge>;
  if (c.removed && c.removed !== c.cleaned) return "Cleanup queued";
  if (c.approved) return c.approved === 1 ? "1 file" : c.approved + " files";
  if (c.published || c.pending) {
    const uploaded = (c.published ?? 0) + (c.pending ?? 0);
    if (uploaded < fields.expected)
      return uploaded + " of " + fields.expected + " uploaded";
    if (c.published && c.pending)
      return c.published + " published · " + c.pending + " pending";
    return c.published ? "Published" : "Pending review";
  }
  if (c.added || c.dropped || c.reassigned)
    return [
      c.added && c.added + " added",
      c.dropped && c.dropped + " dropped",
      c.reassigned && c.reassigned + " reassigned",
    ]
      .filter(Boolean)
      .join(" · ");
  if (c.entries) return c.entries + " entries";
  if (c.linked) return c.linked + " linked";
  if (c.removed) return c.removed + " removed";
}

function Row({ row, open, toggle, filters }) {
  const { actor, target, term, courses, at, action } = row;
  const hint = summary(row);
  const role = [actor.role, actor.roll].filter(Boolean).join(" · ");
  const context = courses?.filter((code) => code !== target).join(", ");
  return (
    <tbody>
      <tr className="operation-row" onClick={toggle}>
        <td>
          <strong>{action}</strong>
          {hint && <small>{hint}</small>}
        </td>
        <td>
          {term && term === target ? <Term id={term} /> : target}
          {context && <small>{context}</small>}
        </td>
        <td>
          {actor.name}
          <small>{role}</small>
        </td>
        <td>
          <When at={at} />
        </td>
        <td>
          <Button
            size="icon"
            variant="ghost"
            aria-label={
              (open ? "Close" : "Show") +
              " details for " +
              action +
              " · " +
              target
            }
            aria-expanded={open}
          >
            {open ? <FiX aria-hidden /> : <FiChevronDown aria-hidden />}
          </Button>
        </td>
      </tr>
      {open && (
        <tr className="detail">
          <td colSpan={5}>
            <OperationDetails id={row.id} filters={filters} />
          </td>
        </tr>
      )}
    </tbody>
  );
}

const first = { filters: { query: "" }, pages: [] };
export default function Operations() {
  const [request, setRequest] = useState(first);
  const [result, setResult] = useState({});
  const [options, setOptions] = useState({ actions: [], terms: [] });
  const [open, setOpen] = useState(null);
  const [panel, setPanel] = useState(false);
  const heading = useRef(null);
  const { filters, pages, until } = request;
  const { data, error } = result.request === request ? result : {};
  const applied = Object.entries(filters).filter(
    ([key, value]) => key !== "query" && value && value !== "all",
  ).length;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const data = await readOperations(
            "search",
            {
              filters,
              until,
              before: pages.at(-1),
              options: !until && !request.typing,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (data.actions)
            setOptions({
              actions: data.actions.sort(),
              terms: data.terms.sort().reverse(),
            });
          setResult({ request, data });
        } catch (error) {
          if (!controller.signal.aborted) setResult({ request, error });
        }
      },
      request.typing ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, filters, pages, until]);
  useEffect(() => {
    if (!data?.items.length) return;
    const deadline = Math.min(
      ...data.items.map((row) => Date.parse(row.expires)),
    );
    let timer;
    function expire() {
      clearTimeout(timer);
      const now = Date.now();
      if (now < deadline) {
        timer = setTimeout(expire, Math.min(2147483647, deadline - now));
        return;
      }
      const items = data.items.filter((row) => Date.parse(row.expires) > now);
      setResult({ request, data: { ...data, items } });
    }
    timer = setTimeout(
      expire,
      Math.min(2147483647, Math.max(0, deadline - Date.now())),
    );
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [request, data]);

  function update(next, typing = false) {
    setOpen(null);
    setRequest({ filters: next, pages: [], typing });
  }
  function go(next) {
    setOpen(null);
    setRequest({ filters, pages: next, until: data.until });
    heading.current.focus();
    heading.current.scrollIntoView({ block: "start" });
  }
  return (
    <div className="admin-page operations">
      <PageHeading title="Operations">
        <Download filters={filters} items={data?.items} />
      </PageHeading>
      <FilterBar
        label="Search people, files or folders"
        value={filters.query}
        onChange={(query) => update({ ...filters, query }, true)}
      >
        <Button
          variant="outline"
          aria-expanded={panel}
          onClick={() => setPanel(!panel)}
        >
          <FiFilter aria-hidden />
          Filters{applied > 0 && " (" + applied + ")"}
        </Button>
        <Button variant="outline" onClick={() => update(filters)}>
          <FiRefreshCw aria-hidden />
          Refresh
        </Button>
      </FilterBar>
      {panel && (
        <Filters
          filters={filters}
          apply={(next) => {
            setPanel(false);
            update(next);
          }}
          options={options}
        />
      )}
      <div tabIndex={-1} ref={heading} className="scroll-mt-20">
        {error ? (
          <ListError title={error.message} onRetry={() => update(filters)} />
        ) : !data ? (
          <Loader text="Loading operations…" />
        ) : !data.items.length ? (
          <EmptyState
            title={
              applied || filters.query
                ? "No matching operations"
                : "No operations yet"
            }
          />
        ) : (
          <Table className="directory operation-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Item</th>
                <th>Performed by</th>
                <th>When (IST)</th>
                <th>
                  <span className="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            {data.items.map((row) => (
              <Row
                key={row.id}
                row={row}
                filters={filters}
                open={open === row.id}
                toggle={() => setOpen(open === row.id ? null : row.id)}
              />
            ))}
          </Table>
        )}
      </div>
      {data && (
        <ReviewPages
          label="Operation pages"
          page={{
            number: pages.length + 1,
            back: () => go(pages.slice(0, -1)),
            forward: (next) => go([...pages, next]),
          }}
          next={data.next}
        />
      )}
    </div>
  );
}
