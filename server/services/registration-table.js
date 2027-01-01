import { parentPort, workerData } from "node:worker_threads";
import { Tokenizer, TokenizerMode } from "parse5";
import { coursePattern } from "../utils/content-fields.js";
import { normalizeCourseCode } from "../utils/course.js";

function invalid() {
  throw new Error("Unexpected registration table");
}

const headings = [
  "slno",
  "studentname",
  "studentrollno",
  "coursecode",
  "coursename",
  "creditaudit",
  "approvalstatus",
  "adjustmentstatus",
  "year",
  "session",
];
const heading = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const pendingAdjustment =
  /^course (?:add|dropping|change) requested(?: to [^,]*)?,\s*pending at .+$/i;

// Tokenize the full report without building a DOM or executing page scripts
export function parseRoster(html, term) {
  const [year, session] = term.split("/");
  const students = {};
  let row, cell, ignored;
  let table = false,
    closed = false,
    finished = false;
  let title = false,
    caption = "",
    outside = "";
  let serial = 0,
    header = false;
  function append({ chars }) {
    if (ignored) return;
    if (finished && chars.trim()) invalid();
    if (cell) {
      row[row.length - 1] += chars;
      if (row.at(-1).length > 1024) invalid();
    } else if (table) {
      if (chars.trim()) invalid();
    } else if (title) caption += chars;
    else outside += chars;
    if (caption.length > 128 || outside.length > 4096) invalid();
  }
  function readRow() {
    if (row.length !== headings.length) invalid();
    if (!header) {
      if (row.some((value, i) => heading(value) !== headings[i])) invalid();
      header = true;
      return;
    }
    const [number, , roll, course, , , approval, adjustment, yr, sess] = row;
    const code = normalizeCourseCode(course);
    serial++;
    if (
      number !== String(serial) ||
      serial > 150000 ||
      yr !== year ||
      sess !== session ||
      !coursePattern.test(code) ||
      !/^(Approved|Pending|Rejected)$/.test(approval) ||
      (adjustment && !pendingAdjustment.test(adjustment))
    )
      invalid();
    // Prefixed rolls cannot sign in to CourseHub
    if (/^[A-Za-z]\d{9}$/.test(roll) || code.includes("SA")) return;
    if (!/^[1-9]\d{8}$/.test(roll)) invalid();
    const list = (students["r" + roll] ??= new Map());
    const previous = list.get(code);
    if (
      previous &&
      (previous.approval !== approval || previous.adjustment !== adjustment)
    )
      invalid();
    list.set(code, { approval, adjustment });
  }
  const parser = new Tokenizer(
    {},
    {
      onStartTag({ tagName: tag, attrs }) {
        if (!table && !title && !ignored) outside += " ";
        if (finished || tag === "form" || tag === "input" || tag === "select")
          invalid();
        if (tag === "script" || tag === "style") {
          if (table || title) invalid();
          ignored = tag;
          parser.state =
            tag === "script"
              ? TokenizerMode.SCRIPT_DATA
              : TokenizerMode.RAWTEXT;
        } else if (tag === "h1") {
          if (title || table || closed || caption) invalid();
          title = true;
        } else if (tag === "table") {
          if (
            table ||
            closed ||
            title ||
            caption.trim() !== "Student List for All"
          )
            invalid();
          table = true;
        } else if (tag === "tr") {
          if (!table || row) invalid();
          row = [];
        } else if (tag === "td" || tag === "th") {
          if (
            !row ||
            cell ||
            tag !== (header ? "td" : "th") ||
            row.length >= headings.length ||
            attrs.some(
              (a) => /^(colspan|rowspan)$/.test(a.name) && a.value !== "1",
            )
          )
            invalid();
          cell = tag;
          row.push("");
        } else if (tag === "a" || tag === "link") {
          if (
            table ||
            attrs.some(
              (a) =>
                /^(rel|href)$/.test(a.name) &&
                /\b(?:next|prev|previous|page)\b/i.test(a.value),
            )
          )
            invalid();
        }
      },
      onEndTag({ tagName: tag }) {
        if (tag === ignored) ignored = null;
        else if (tag === "h1") title = false;
        else if (tag === "td" || tag === "th") {
          if (cell !== tag) invalid();
          cell = null;
          row[row.length - 1] = row.at(-1).trim();
        } else if (tag === "tr") {
          if (!row || cell) invalid();
          readRow();
          row = null;
        } else if (tag === "table") {
          if (!table || row) invalid();
          table = false;
          closed = true;
        } else if (tag === "html") {
          if (!closed || finished) invalid();
          finished = true;
        }
      },
      onCharacter: append,
      onWhitespaceCharacter: append,
      onNullCharacter: invalid,
      onParseError: invalid,
      onComment() {},
      onDoctype() {},
      onEof() {},
    },
  );
  parser.write(html, true);
  const partial =
    /\b(?:page|next|previous|partial|truncated|Jan-May|July-Nov|20\d\d)\b/i;
  if (
    !finished ||
    !header ||
    !serial ||
    partial.test(outside.replace(/©\s*20\d\d/g, ""))
  )
    invalid();
  for (const [key, list] of Object.entries(students)) {
    const codes = [];
    for (const [code, { approval }] of list) {
      if (approval === "Pending" || approval === "Approved") codes.push(code);
    }
    // A roll with only rejected courses is still present in the report
    students[key] = codes.sort();
  }
  if (!Object.values(students).some((codes) => codes.length)) invalid();
  return students;
}

if (workerData?.roster) {
  const html = new TextDecoder(workerData.charset, { fatal: true }).decode(
    workerData.roster,
  );
  parentPort.postMessage(JSON.stringify(parseRoster(html, workerData.term)));
}
