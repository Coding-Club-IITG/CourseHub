"""python3 tools/academic-data.py TASK TERM INPUT OUTPUT_DIR
Tasks: offerings, slots, notice, registrations. TERM looks like 2027/Jan-May.
Use --window midSem or endSem for notices. For authorized registration
fetches use portal as INPUT and --authorized. Use --help for column mappings.
"""

import argparse
import csv
import datetime as dt
import hashlib
import html
from html.parser import HTMLParser
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile


ROOT = Path(__file__).resolve().parents[1]
COLUMNS = json.loads((ROOT / "server/modules/academic/columns.json").read_text())
LIMIT = 32 * 1024**2


def require(condition, message):
    if not condition:
        raise ValueError(message)


def xml(archive, path):
    raw = archive.read(path)
    require(b"<!DOCTYPE" not in raw.upper(), "Unexpected XML declaration")
    return ET.fromstring(raw)


def sheet(data, warnings):
    with zipfile.ZipFile(io.BytesIO(data)) as book:
        require(sum(i.file_size for i in book.infolist()) <= 4 * LIMIT, "Workbook too large")
        count = len(xml(book, "xl/workbook.xml").findall(".//{*}sheet"))
        if count != 1:
            warnings.append(f"{count} sheets. Review additional sheets separately.")
        strings = []
        if "xl/sharedStrings.xml" in book.namelist():
            strings = ["".join(s.itertext()) for s in xml(book, "xl/sharedStrings.xml")]
        for row in xml(book, "xl/worksheets/sheet1.xml").iterfind(".//{*}row"):
            cells = []
            for c in row.findall("{*}c"):
                col = 0
                address = re.fullmatch(r"([A-Z]{1,3})[0-9]+", c.get("r", ""))
                require(address, "Missing cell address")
                for ch in address[1]:
                    col = col * 26 + ord(ch) - 64
                require(len(cells) < col <= 128, "Unexpected worksheet columns")
                require(c.find("{*}f") is None, "Export formulas as plain text first")
                value = c.findtext("{*}v", "")
                if c.get("t") == "s":
                    value = strings[int(value)]
                if c.get("t") == "inlineStr":
                    require(c.find("{*}is") is not None, "Missing inline string")
                    value = "".join(c.find("{*}is").itertext())
                cells.extend([""] * (col - len(cells) - 1) + [value])
            if any(cells):
                yield cells


class Table(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.cell, self.row = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            require(self.row is None, "Nested or incomplete registration table")
            self.row = []
        if tag in ("td", "th") and self.row is not None:
            require(self.cell is None, "Missing column boundary")
            self.cell = []

    def handle_data(self, value):
        if self.cell is not None:
            self.cell.append(value)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append("".join(self.cell))
            self.cell = None
        if tag == "tr" and self.row is not None:
            require(self.cell is None, "Truncated table cell")
            if self.row:
                self.rows.append(self.row)
            self.row = None


def header(value):
    return re.sub("[^a-z0-9]", "", value.lower())


def records(data, warnings):
    if data.startswith(b"PK"):
        rows = list(sheet(data, warnings))
    elif data.removeprefix(b"\xef\xbb\xbf").lstrip().startswith(b"<"):
        table = Table()
        require(len(re.findall(rb"<table\b", data.lower())) == 1 and len(re.findall(rb"</table\s*>", data.lower())) == 1, "Choose one complete table")
        table.feed(data.decode("utf-8-sig"))
        table.close()
        require(table.row is None and b"</table>" in data.lower(), "Incomplete table")
        rows = table.rows
    else:
        rows = list(csv.reader(io.StringIO(data.decode("utf-8-sig")), strict=True))
    require(len(rows) > 1, "Missing table or data rows")
    keys = list(map(header, rows[0]))
    require(len(set(keys)) == len(keys), "Duplicate headings")
    for i, row in enumerate(rows[1:], 2):
        require(not any(row[len(keys):]), f"Extra columns on row {i}")
        yield i, dict(zip(keys, (v.strip() for v in row + [""] * (len(keys)-len(row)))))


def code(raw, i):
    result = re.sub(r"\s+", "", raw.upper())
    require(re.fullmatch(r"[A-Z0-9][A-Z0-9._+-]{0,63}", result), f"Check course code on row {i}")
    return result


def offerings(data, args, warnings):
    names, result, parity = {}, {}, set()
    for i, row in records(data, warnings):
        key = code(row["coursecode"], i)
        title = html.unescape(row["coursename"]).strip()
        require(title, f"Missing title on row {i}")
        names.setdefault(key, set()).add(title)
        raw = row.get("courseduration", "")
        duration = {"fullsemester": "full", "premidsem": "pre", "postmidsem": "post"}.get(header(raw), "unknown")
        slot = row["examslot"].upper()
        if slot in ("NA", "-", "--"):
            slot = ""
        if slot and not re.fullmatch("[A-G]1?", slot):
            warnings.append(f"Row {i} has a nonstandard slot")
        scope = [row[k] for k in ("programme", "semester", "department", "specializationdiscipline")]
        if scope[0].lower() == "btech" and scope[1].isdigit() and int(scope[1]):
            parity.add(int(scope[1]) % 2)
        serialized = json.dumps([args.term, key, *scope, ""], ensure_ascii=False, separators=(",", ":"))
        ident = hashlib.sha256(serialized.encode()).hexdigest()[:16]
        item = [args.term, ident, key, *scope, "", duration, slot]
        if ident in result and result[ident] == item:
            warnings.append(f"Row {i} repeats an existing scope.")
        elif ident in result:
            warnings.append(f"Conflicting scope on row {i}. Supply a section and separate ID.")
            result[ident][-2:] = ["unknown", ""]
        else:
            result[ident] = item
    require(not parity or int(args.term.endswith("July-Nov")) in parity,
            "Semester parity disagrees with the requested term. Verify the workbook.")
    known = {"coursecode", "coursename", "courseduration", "examslot", "programme",
             "semester", "department", "specializationdiscipline"}
    extra = sorted(set(row) - known)
    if extra:
        warnings.append("Ignored headings: " + ", ".join(extra))
    titles = []
    for key, values in names.items():
        if len(values) == 1:
            titles.append([key, next(iter(values))])
        else:
            warnings.append(f"{key} has competing names. Title omitted.")
    warnings.append(f"{i-1} source rows. Review repeated scopes, unknown durations and blank slots.")
    return {"offerings": list(result.values()), "titles": titles}


def registration_rows(data, args, warnings):
    students, rows = set(), {}
    for i, row in records(data, warnings):
        def field(option, choices):
            matches = [k for k in ([header(option)] if option else choices) if k in row]
            require(len(matches) == 1, "Map the roll and course headings explicitly")
            return row[matches[0]]
        roll = field(args.roll_column, ["roll", "rollno", "rollnumber"])
        require(re.fullmatch("[1-9][0-9]{8}", roll), f"Invalid roll on row {i}")
        require(row.get("term", args.term) == args.term, f"Wrong term on row {i}")
        key = code(field(args.course_column, ["course", "coursecode", "courseno"]), i)
        require("SA" not in key, f"Review the excluded category on row {i} before exporting")
        ident = row.get("offeringid", "")
        require((roll, key) not in rows, f"Duplicate enrollment on row {i}")
        rows[roll, key] = [args.term, roll, key, ident]
        students.add(roll)
    warnings.append(f"{len(students)} distinct rolls. Verify against the issuer's control totals.")
    return {"registrations": sorted(rows.values())}


def pdf_rows(data, args, warnings):
    raw = subprocess.run(["pdftotext", "-layout", "-", "-"], input=data,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, check=True)
    text = raw.stdout.decode()
    pattern = r"(\d\d-\d\d-\d{4})\s*\(\s*(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)\s*\)"
    def window(values):
        day = dt.datetime.strptime(values[0], "%d-%m-%Y").date()
        require(day.year == int(args.term[:4]) and
                (day.month in (1,2,3,4,5) if args.term.endswith("Jan-May") else day.month in (7,8,9,10,11,12)),
                "Exam outside requested session")
        start, end = [dt.datetime.strptime(v, "%H:%M").strftime("%H:%M") for v in values[1:]]
        require(start < end, "Check the exam duration")
        return [day.isoformat(), start, end]
    if args.task == "notice":
        require(args.window, "Choose --window for the notice")
        found = set()
        for match in re.finditer(r"\b([A-Za-z]{2,5} *\d{2,5}[A-Za-z0-9.-]*) +" + pattern, text):
            found.add((code(match[1], 0), args.window, *window(match.groups()[1:])))
        warnings.append("Course-only extract. Verify wrapped lines and changes against the notice.")
        return {"notice": sorted(found)}
    seen, result = set(), []
    for line in text.splitlines():
        match = re.match(r"^\s*([A-G]1?)\s+", line)
        if not match:
            continue
        values = re.findall(pattern, line)
        require(len(values) == 2 and match[1] not in seen, "Check the slot layout")
        seen.add(match[1])
        for kind, valueset in zip(("midSem", "endSem"), values):
            result.append([match[1], kind, *window(valueset)])
    require(len(seen) == 14 and len(re.findall(pattern,text)) == 28, "Review missing or extra slots")
    if args.term.endswith("Jan-May") and "monsoon" in text.lower():
        warnings.append("The printed season disagrees with the dates. Check the source.")
    return {"slots": result}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("Unexpected portal redirect")


def load(args):
    if args.input == "portal":
        require(args.task == "registrations" and args.authorized, "Authorized registration fetch only")
        year, session = args.term.split("/")
        form = urllib.parse.urlencode(dict(yr=year, sess=session, cid="All")).encode()
        client = urllib.request.build_opener(NoRedirect)
        with client.open("https://academic.iitg.ac.in/sso/gen/student1.jsp", form, timeout=60) as response:
            require(response.status == 200, "Unexpected portal response")
            return response.read(LIMIT + 1)
    with open(args.input, "rb") as source:
        return source.read(LIMIT + 1)


def compare_notice(rows, args, warnings):
    with args.offerings.open(encoding="utf-8-sig") as source:
        offers = list(csv.DictReader(source))
    with args.slots.open(encoding="utf-8-sig") as source:
        slots = {(r["slot"], r["type"]): [r["date"], r["start"], r["end"]]
                 for r in csv.DictReader(source)}
    addresses = {}
    for offer in offers:
        require(offer["term"] == args.term, "Offered courses are from another term")
        addresses.setdefault(offer["code"], []).append(offer)
    changes = []
    for key, window_name, *actual in rows:
        records = addresses.get(key, [])
        if not records:
            warnings.append(f"Check unmapped course {key}")
        for offer in records:
            expected = slots.get((offer["examSlot"], window_name))
            duration = offer["duration"]
            occurs = duration == "full" or (duration, window_name) in (
                ("pre", "midSem"), ("post", "endSem"))
            if actual != expected or not occurs:
                changes.append([key, offer["offeringId"], window_name,
                                *(expected or ["", "", ""]), *actual])
    if changes:
        warnings.append("Compare each difference before writing an exception. Missing rows never cancel an exam.")
    else:
        warnings.append("No difference detected for matched rows.")
    return changes


def batches(name, rows):
    if name != "registrations" or len(rows) <= 9999:
        yield name, rows
        return
    first = 0
    part = 1
    while first < len(rows):
        end = min(first + 9999, len(rows))
        while end < len(rows) and end > first and rows[end-1][1] == rows[end][1]:
            end -= 1
        require(end > first, "Too many rows for one roll")
        yield f"registrations-{part:02d}", rows[first:end]
        first = end
        part += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", choices=["offerings", "registrations", "slots", "notice"])
    parser.add_argument("term")
    parser.add_argument("input")
    parser.add_argument("output", type=Path)
    parser.add_argument("--authorized", action="store_true")
    parser.add_argument("--window", choices=["midSem", "endSem"])
    parser.add_argument("--roll-column")
    parser.add_argument("--course-column")
    parser.add_argument("--offerings", type=Path, help="Compare notice against this offerings CSV")
    parser.add_argument("--slots", type=Path, help="Slot CSV for the same term")
    args = parser.parse_args()
    require(re.fullmatch(r"20\d\d/(Jan-May|July-Nov)", args.term), "Select YYYY/Jan-May or YYYY/July-Nov")
    if args.input != "portal":
        stamp = re.search(r"(?i)(?<![a-z])(jan(?:uary)?|july?)[ _-]?(?:20)?(\d{2})(?!\d)", Path(args.input).stem)
        if stamp:
            season = "Jan-May" if stamp[1].lower().startswith("jan") else "July-Nov"
            require(args.term == f"20{stamp[2]}/{season}", "File name disagrees with the selected term")
    data = load(args)
    require(0 < len(data) <= LIMIT, "Empty or oversized input")
    warnings = []
    convert = {"offerings": offerings, "registrations": registration_rows}.get(args.task, pdf_rows)
    tables = convert(data, args, warnings)
    require(all(tables.values()), "No usable rows")
    if args.offerings or args.slots:
        require(args.task == "notice" and args.offerings and args.slots, "Supply both comparison files for a notice")
        differences = compare_notice(tables["notice"], args, warnings)
        if differences:
            tables["differences"] = differences
    for entries in tables.values():
        for row in entries:
            require(all(len(col) <= 256 and not re.search(r"[\x00-\x1f\ufffd]", col)
                        and not re.match(r"^[=@+]|^-(?!-?$)", col.lstrip()) for col in row),
                    "Check long, multiline or formula-like cells before exporting")
    os.umask(0o077)
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    report = {"schemaVersion": 1, "term": args.term, "task": args.task, "sourceHash": hashlib.sha256(data).hexdigest(),
              "created": dt.datetime.now(dt.timezone.utc).isoformat(), "files": {}, "warnings": warnings}
    formats = dict(COLUMNS, notice="code,window,date,start,end",
                   differences="code,offeringId,window,slotDate,slotStart,slotEnd,noticeDate,noticeStart,noticeEnd")
    for name, entries in tables.items():
        headings = formats[name]
        for filename, rows in batches(name, entries):
            path = args.output / (filename + ".csv")
            with path.open("x", newline="", encoding="utf8") as output:
                writer = csv.writer(output)
                writer.writerow(headings.split(","))
                for row in rows:
                    writer.writerow(row)
            report["files"][path.name] = {"count": len(rows), "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
    (args.output / "review.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report["files"]), *warnings, sep="\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, csv.Error, IndexError, ET.ParseError,
            zipfile.BadZipFile, subprocess.SubprocessError) as error:
        sys.exit(str(error) if isinstance(error, ValueError) else "Check input, headers, format and output directory")
