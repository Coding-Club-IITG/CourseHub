import { parentPort, workerData } from "node:worker_threads";
import { Tokenizer } from "parse5";
import { coursePattern } from "../utils/content-fields.js";
import { normalizeCourseCode } from "../utils/course.js";

function invalid() {
  throw new Error("Unexpected registration table");
}

const heading = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function columns(row) {
  const names = row.map(heading);
  function find(pattern, required = false) {
    const indexes = names.flatMap((key, i) => (pattern.test(key) ? [i] : []));
    if (indexes.length > 1 || (required && !indexes.length)) invalid();
    return indexes[0];
  }
  return {
    size: row.length,
    roll: find(/^roll(no|number)?$/, true),
    course: find(/^course(code|no)?$/, true),
    term: find(/^term$/),
    session: find(/^session$/),
    year: find(/^year$/),
    status: find(/status|approval|dropped|withdraw/),
  };
}

// Read the table in order without building a document tree for the entire institute
export function parseRoster(html, term) {
  const [year, session] = term.split("/");
  const students = {};
  let fields, row, cell;
  let table = false,
    closed = false,
    count = 0;
  function append({ chars }) {
    if (cell) {
      row[row.length - 1] += chars;
      if (row.at(-1).length > 1024) invalid();
    } else if (table && chars.trim()) invalid();
  }
  function readRow() {
    if (!fields) {
      fields = columns(row);
      return;
    }
    const roll = row[fields.roll];
    const code = normalizeCourseCode(row[fields.course]);
    if (
      row.length !== fields.size ||
      !/^[1-9]\d{8}$/.test(roll) ||
      !coursePattern.test(code) ||
      (fields.term != null && row[fields.term] !== term) ||
      (fields.year != null && row[fields.year] !== year) ||
      (fields.session != null && row[fields.session] !== session) ||
      (fields.status != null &&
        !/^(registered|approved|active)$/i.test(row[fields.status]))
    )
      invalid();
    if (code.includes("SA")) return;
    const list = (students["r" + roll] ??= new Set());
    if (list.has(code) || ++count > 150000) invalid();
    list.add(code);
  }

  new Tokenizer(
    {},
    {
      onStartTag({ tagName: tag, attrs }) {
        if (tag === "form" || tag === "input" || tag === "script") invalid();
        if (tag === "table") {
          if (table || closed) invalid();
          table = true;
        } else if (tag === "tr") {
          if (!table || row) invalid();
          row = [];
        } else if (tag === "td" || tag === "th") {
          if (
            !row ||
            cell ||
            row.length >= 128 ||
            attrs.some(
              (a) => /^(colspan|rowspan)$/.test(a.name) && a.value !== "1",
            )
          )
            invalid();
          cell = tag;
          row.push("");
        }
      },
      onEndTag({ tagName: tag }) {
        if (tag === "td" || tag === "th") {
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
  ).write(html, true);
  if (!closed || !count) invalid();
  for (const key of Object.keys(students))
    students[key] = [...students[key]].sort();
  return students;
}

if (workerData?.roster) {
  const html = new TextDecoder("utf-8", { fatal: true }).decode(
    workerData.roster,
  );
  parentPort.postMessage(JSON.stringify(parseRoster(html, workerData.term)));
}
