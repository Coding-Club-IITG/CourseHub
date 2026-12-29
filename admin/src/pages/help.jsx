import Loader from "../../../ui/loader";
import { Fragment, useState } from "react";
import { FiChevronDown, FiX, FiRefreshCw } from "react-icons/fi";
import {
  PageHeading,
  FilterBar,
  ModeSwitch,
  EmptyState,
} from "@/components/ui/page";
import { Table } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { helpApi, refreshCount } from "@/apis/help";
import {
  Conversation,
  HelpIcon,
  timeLabel,
  useRequests,
  statuses,
} from "../../../ui/help";

function Action({ icon, secondary, children, ...props }) {
  return (
    <Button
      type="button"
      size="sm"
      className="px-2.5"
      variant={secondary ? "outline" : "primary"}
      {...props}
    >
      <HelpIcon name={icon} size={16} />
      {children}
    </Button>
  );
}

export default function HelpQueue() {
  const [status, setStatus] = useState("needs");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const { result, error, reload, pager, reset } = useRequests(
    helpApi,
    status,
    search,
  );
  function filter(change) {
    return (value) => {
      setExpanded(null);
      reset();
      change(value);
    };
  }
  function update() {
    setExpanded(null);
    reload();
    refreshCount();
  }
  return (
    <div className="admin-page">
      <PageHeading title="Help requests" count={result?.total} />
      <FilterBar
        label="Search student or subject"
        value={search}
        onChange={filter(setSearch)}
      >
        <ModeSwitch
          options={Object.entries(statuses)}
          value={status}
          onChange={filter(setStatus)}
        />
      </FilterBar>
      {error ? (
        <EmptyState title={error}>
          <Button onClick={reload}>
            <FiRefreshCw />
            Retry
          </Button>
        </EmptyState>
      ) : !result ? (
        <Loader text="Loading requests…" />
      ) : !result.total ? (
        <EmptyState
          title={search ? "No matching requests" : "No requests here"}
        />
      ) : (
        <Table className="directory">
          <thead>
            <tr>
              <th className="w-[29%]">Subject</th>
              <th className="w-[20%]">Student</th>
              <th>Email</th>
              <th className="w-[170px]">Status</th>
              <th className="w-20">Details</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map(({ _id, subject, updated, student }) => {
              const open = expanded === _id;
              return (
                <Fragment key={_id}>
                  <tr>
                    <td>
                      <strong>{subject}</strong>
                      <div className="text-sm text-muted-foreground">
                        {timeLabel(updated)}
                      </div>
                    </td>
                    <td className="wide">
                      <strong>{student.name}</strong>
                      <div className="text-sm text-muted-foreground">
                        {student.rollNumber}
                      </div>
                    </td>
                    <td className="wide">{student.email}</td>
                    <td className="wide">
                      <Badge
                        variant={
                          status === "resolved"
                            ? "success"
                            : status === "needs"
                              ? "warning"
                              : "secondary"
                        }
                      >
                        {statuses[status]}
                      </Badge>
                    </td>
                    <td>
                      <Button
                        aria-label={(open ? "Close " : "View ") + subject}
                        aria-expanded={open}
                        variant="ghost"
                        size="icon"
                        onClick={() => setExpanded(open ? null : _id)}
                      >
                        {open ? <FiX /> : <FiChevronDown />}
                      </Button>
                    </td>
                  </tr>
                  {open && (
                    <tr className="detail">
                      <td colSpan="5" className="bg-(--ch-subtle)">
                        <div className="p-3">
                          <Conversation
                            api={helpApi}
                            id={_id}
                            student={student.name || student.email}
                            onChange={update}
                            Action={Action}
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </Table>
      )}
      {pager}
    </div>
  );
}
