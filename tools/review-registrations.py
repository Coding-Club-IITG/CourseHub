"""python3 tools/review-registrations.py TERM CURRENT.csv [MORE.csv ...]
Optional: --previous OLD.csv [MORE.csv ...] --cohorts GROUPS.csv
Use the same term for both registration exports. GROUPS.csv has roll,cohort.
Print a private JSON review of course patterns and changes.
"""

import argparse
from collections import Counter, defaultdict
import csv
import json
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1]
COLUMNS = json.loads((ROOT / "server/modules/academic/columns.json").read_text())


def rows(path, label, header):
    # Use source positions so the report needn't repeat names, rolls or file paths
    keys = header.split(",")
    line = 1
    try:
        with path.open(encoding="utf-8-sig", newline="") as source:
            reader = csv.reader(source, strict=True)
            if next(reader, None) != keys:
                raise ValueError(f"{label}: expected {header}")
            for line, row in enumerate(reader, 2):
                ref = f"{label}:{line}"
                if len(row) != len(keys) or any(
                    "\n" in value or "\r" in value or "\0" in value for value in row
                ):
                    raise ValueError(f"{ref}: check columns and line breaks")
                fields = dict(zip(keys, (v.strip() for v in row)))
                if not re.fullmatch("[1-9][0-9]{8}", fields["roll"]):
                    raise ValueError(f"{ref}: check roll")
                yield ref, fields
            if line == 1:
                raise ValueError(f"{label}: no data rows")
    except (OSError, UnicodeError, csv.Error) as error:
        raise ValueError(
            f"{label}: cannot read file as UTF-8 CSV near row {line}"
        ) from error


def registrations(paths, label, term):
    students = defaultdict(dict)
    for part, path in enumerate(paths, 1):
        for ref, row in rows(path, f"{label}:{part}", COLUMNS["registrations"]):
            if row["term"] != term:
                raise ValueError(f"{ref}: wrong term")
            code = re.sub(r"\s+", "", row["course"].upper())
            if not re.fullmatch(r"[A-Z0-9][A-Z0-9._+-]{0,63}", code) or re.search(
                r"\d{9}", code
            ):
                raise ValueError(
                    f"{ref}: check course code before including in a report"
                )
            courses = students[row["roll"]]
            if code in courses:
                raise ValueError(
                    f"{ref}: duplicate registration with {courses[code][0]}"
                )
            courses[code] = (ref, row["offeringId"])
    return students


def cohorts(path):
    mapping = {}
    groups = {}
    if path:
        for ref, row in rows(path, "cohorts", "roll,cohort"):
            roll = row["roll"]
            if not row["cohort"] or roll in mapping:
                raise ValueError(f"{ref}: supply one verified cohort per student")
            # The first mapping row identifies the group without exposing its label
            mapping[roll] = groups.setdefault(row["cohort"], ref)
    return mapping


def first_row(courses):
    return next(iter(courses.values()))[0]


def profile(students):
    frequency = Counter()
    loads = Counter()
    bundles = defaultdict(list)
    for courses in students:
        frequency.update(courses.keys())
        loads[len(courses)] += 1
        bundles[tuple(sorted(courses))].append(first_row(courses))

    return {
        "students": len(students),
        "coursesPerStudent": dict(sorted(loads.items())),
        "studentsPerCourse": dict(frequency.most_common()),
        "bundles": [
            {"courses": codes, "students": len(refs), "example": refs[0]}
            for codes, refs in sorted(bundles.items(), key=lambda item: len(item[1]))
        ],
    }


def changes(current, previous):
    result = []
    for roll in sorted(current.keys() | previous.keys()):
        before = previous.get(roll, {})
        after = current.get(roll, {})
        if not before or not after:
            result.append(
                {
                    "change": "new student" if after else "missing student",
                    "example": first_row(after or before),
                    "courses": sorted(after or before),
                }
            )
            continue
        added = {code: after[code][0] for code in sorted(after.keys() - before.keys())}
        dropped = {
            code: before[code][0] for code in sorted(before.keys() - after.keys())
        }
        reassigned = {
            code: {"previous": before[code][0], "current": after[code][0]}
            for code in sorted(before.keys() & after.keys())
            if before[code][1] != after[code][1]
        }
        if added or dropped or reassigned:
            result.append(
                {
                    "change": "courses changed",
                    "example": first_row(after),
                    "added": added,
                    "dropped": dropped,
                    "reassigned": reassigned,
                }
            )
    return result


def report(args):
    if not re.fullmatch(r"20[0-9]{2}/(Jan-May|July-Nov)", args.term):
        raise ValueError("Choose YYYY/Jan-May or YYYY/July-Nov")
    current = registrations(args.current, "current", args.term)
    mapping = cohorts(args.cohorts)
    groups = {group: [] for group in mapping.values()}
    for roll, courses in current.items():
        groups.setdefault(mapping.get(roll, "ungrouped"), []).append(courses)
    expected = Counter(mapping.values())
    result = {
        "term": args.term,
        "students": len(current),
        "pairs": sum(map(len, current.values())),
        "groups": {
            group: {**profile(students), "mappedStudents": expected.get(group)}
            for group, students in groups.items()
        },
    }
    if args.previous:
        previous = registrations(args.previous, "previous", args.term)
        result["previousStudents"] = len(previous)
        result["previousPairs"] = sum(map(len, previous.values()))
        result["changes"] = changes(current, previous)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("term")
    parser.add_argument(
        "current", type=Path, nargs="+", help="All current registration parts"
    )
    parser.add_argument(
        "--previous", type=Path, nargs="+", help="All prior parts for the same term"
    )
    parser.add_argument(
        "--cohorts", type=Path, help="Verified private roll,cohort mapping"
    )
    args = parser.parse_args()
    try:
        json.dump(report(args), sys.stdout, indent=2)
        print()
    except ValueError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
