// One record per line. Reject incomplete quotes and extra fields before any write.
function fields(line, number) {
  const values = [];
  let pos = 0;
  const cell = /[ \t]*(?:"((?:[^"]|"")*)"[ \t]*|([^",]*))(,|$)/y;
  do {
    cell.lastIndex = pos;
    const match = cell.exec(line);
    if (!match)
      throw Error(
        "Row " + number + " has invalid quotes. Use one line per course.",
      );
    values.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    pos = cell.lastIndex;
    if (!match[3]) return values;
  } while (pos <= line.length);
}

export function analyzeCourses(text, courses) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const headers = fields(lines.shift(), 1).map((h) => h.toLowerCase());
  if (
    !headers.includes("name") ||
    !headers.includes("code") ||
    new Set(headers).size !== headers.length
  )
    throw Error("Use unique column headings including code and name.");
  const normalize = (code) => code.replace(/\s+/g, "").toUpperCase();
  const catalog = new Map(courses.map((c) => [normalize(c.code), c.name]));
  const seen = new Set();
  const missingCourses = [],
    nameConflicts = [];
  let skipped = 0;
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const row = fields(line, i + 2);
    const code = normalize(row[headers.indexOf("code")] || "");
    const name = row[headers.indexOf("name")];
    if (
      row.length !== headers.length ||
      !name ||
      !/^[A-Z0-9][A-Z0-9._+-]*$/.test(code)
    )
      throw Error(
        "Check the code, name and column count in row " + (i + 2) + ".",
      );
    if (seen.has(code))
      throw Error("Duplicate course code " + code + " in row " + (i + 2) + ".");
    seen.add(code);
    if (!catalog.has(code)) missingCourses.push({ code, name });
    else if (catalog.get(code) !== name)
      nameConflicts.push({ code, oldName: catalog.get(code), csvName: name });
    else skipped++;
  });
  if (!seen.size)
    throw Error("Include at least one course below the headings.");
  return { missingCourses, nameConflicts, skipped };
}
