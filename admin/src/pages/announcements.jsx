import Loader from "../../../ui/loader";
import { useEffect, useRef, useState } from "react";
import {
  FiArrowLeft,
  FiPlus,
  FiX,
  FiSend,
  FiEdit2,
  FiEye,
  FiRefreshCw,
} from "react-icons/fi";
import { dayInIndia, indianTime, timeZone } from "../../../ui/academic.mjs";
import { privateApi } from "../../../ui/private-api";
import { API_BASE_URL } from "@/apis/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from "@/components/ui/modal";
import { PageHeading, ModeSwitch, EmptyState } from "@/components/ui/page";

const api = privateApi(API_BASE_URL + "api/admin/announcements");
const audience = { all: "Everyone", br: "BRs only" };

function Notice({ item, children }) {
  return (
    <article className="rounded-xl border p-4 sm:p-6 mb-5 break-words">
      <h2 className="font-bold text-lg">{item.title}</h2>
      <p className="mt-1 whitespace-pre-wrap">{item.text}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Badge variant={item.audience === "br" ? "secondary" : "success"}>
          {audience[item.audience]}
        </Badge>
        <span className="text-sm text-muted-foreground">
          Expires{" "}
          {indianTime(item.until).toLocaleDateString("en-IN", {
            dateStyle: "long",
            timeZone,
          })}{" "}
          IST
        </span>
        {children}
      </div>
    </article>
  );
}

export default function Announcements() {
  const [items, setItems] = useState(null);
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(false);
  const [remove, setRemove] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  const keep = useRef();
  const editing = !!draft;
  useEffect(() => {
    if (remove) keep.current?.focus();
  }, [remove]);
  useEffect(() => {
    let active = true;
    if (!editing) {
      api("")
        .then((data) => {
          if (active) setItems(data.items);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [version, editing]);
  function list() {
    setItems(null);
    setRemove(null);
    setDraft(null);
    setPreview(false);
    setError("");
    refresh((v) => v + 1);
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (remove) await api("/withdraw", { id: remove._id });
      else await api("", draft);
      list();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const failure = error && (
    <p role="alert" className="mb-3 text-danger">
      {error}
    </p>
  );
  const edit = (key, value) =>
    setDraft({ ...draft, [key]: value, key: crypto.randomUUID() });
  const field = "block font-bold mb-5 space-y-2";
  return (
    <div className="admin-page">
      {draft ? (
        <div className="max-w-2xl">
          <Button
            variant="link"
            className="px-0 mb-3"
            onClick={list}
            disabled={busy}
          >
            <FiArrowLeft />
            Active announcements
          </Button>
          <PageHeading
            title={preview ? "Preview announcement" : "New announcement"}
          />
          {failure}
          {preview ? (
            <>
              <Notice item={draft} />
              <p>
                Publish this announcement to{" "}
                {draft.audience === "br" ? "BRs only" : "everyone"}?
              </p>
              <div className="mt-4 flex justify-end gap-3">
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => {
                    setPreview(false);
                    setError("");
                  }}
                >
                  <FiEdit2 />
                  Edit
                </Button>
                <Button disabled={busy} onClick={save}>
                  <FiSend />
                  Publish
                </Button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPreview(true);
              }}
            >
              <label className={field}>
                Title
                <Input
                  required
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => edit("title", e.target.value)}
                />
              </label>
              <label className={field}>
                Message
                <textarea
                  className="block border border-input rounded-lg bg-transparent font-normal w-full p-3"
                  rows={5}
                  required
                  maxLength={2000}
                  value={draft.text}
                  onChange={(e) => edit("text", e.target.value)}
                />
              </label>
              <fieldset className="mb-5">
                <legend className="font-bold mb-2">Audience</legend>
                <ModeSwitch
                  value={draft.audience}
                  options={Object.entries(audience)}
                  onChange={(v) => edit("audience", v)}
                />
              </fieldset>
              <label className={field}>
                Expires at the end of (IST)
                <Input
                  type="date"
                  min={dayInIndia()}
                  required
                  value={draft.until}
                  onChange={(e) => edit("until", e.target.value)}
                />
              </label>
              <Button
                className="flex ml-auto"
                disabled={!draft.title.trim() || !draft.text.trim()}
              >
                <FiEye />
                Preview
              </Button>
            </form>
          )}
        </div>
      ) : (
        <>
          <PageHeading title="Announcements" count={items?.length}>
            <Button
              className="max-sm:w-full"
              onClick={() => {
                setError("");
                setDraft({
                  title: "",
                  text: "",
                  audience: "all",
                  until: dayInIndia(new Date(Date.now() + 30 * 86400000)),
                });
              }}
            >
              <FiPlus />
              New announcement
            </Button>
          </PageHeading>
          {!items ? (
            error ? (
              <>
                {failure}
                <Button onClick={list}>
                  <FiRefreshCw />
                  Retry
                </Button>
              </>
            ) : (
              <Loader text="Loading announcements…" />
            )
          ) : !items.length ? (
            <EmptyState title="No active announcements" />
          ) : (
            items.map((item) => (
              <Notice key={item._id} item={item}>
                <Button
                  className="ml-auto text-danger"
                  variant="outline"
                  onClick={() => setRemove(item)}
                >
                  <FiX />
                  Withdraw
                </Button>
              </Notice>
            ))
          )}
          {remove && (
            <Modal
              label="Withdraw announcement"
              busy={busy}
              onClose={() => {
                setRemove(null);
                setError("");
              }}
            >
              <ModalHeader>Withdraw announcement?</ModalHeader>
              <ModalBody>
                “{remove.title}” will disappear from Notifications.{failure}
              </ModalBody>
              <ModalFooter>
                <Button
                  variant="outline"
                  ref={keep}
                  disabled={busy}
                  onClick={() => {
                    setRemove(null);
                    setError("");
                  }}
                >
                  Keep
                </Button>
                <Button disabled={busy} variant="destructive" onClick={save}>
                  <FiX />
                  Withdraw
                </Button>
              </ModalFooter>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
