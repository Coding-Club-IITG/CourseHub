# Preparing academic CSVs

A maintainer collects the sources, checks them and gives the resulting CSVs to an admin. The admin [reviews and publishes the changes](semester.md). Semester reminders never fetch or publish data. The optional registration job runs separately.

## What to collect

| Data                        | Where to look                                                                                                                      | What to check                                                                                                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offered courses and names   | [IITG Offered Courses](https://iitg.ac.in/acad/offered_courses.php)                                                                | Download the workbook for the selected year and season. Compare repeated codes by programme, semester, department and specialisation. Check names with the department when they differ. |
| Exam slots                  | The slot PDF beside that workbook                                                                                                  | Compare both windows, dates and durations. A classroom slot can differ from the exam slot.                                                                                              |
| Dates and deadlines         | [Academic calendar](https://iitg.ac.in/acad/academic_calendar.php) and [amendments](https://iitg.ac.in/acad/all_announcements.php) | Read the printed term and affected groups. Enter the common first exam day and any separate registration or drop deadlines by hand.                                                     |
| Changes to individual exams | [Academic Affairs notices](https://iitg.ac.in/acad/) and [timetables](https://iitg.ac.in/acad/time_table.php)                      | Check the issue date and any later corrections. Verify the paper's course, section, day, start and finish. Ask for a course-only extract if a notice contains student details.          |
| Registrations               | An authorised academic portal export or an official saved table                                                                    | Obtain the term, covered population and independent totals for students and registration pairs. Check reported drops with the issuing office.                                           |
| BR roster and corrections   | The approved roster and verified requests from the department or BR                                                                | Confirm each person's email and term. Treat a partial list as evidence for review.                                                                                                      |

Keep names, emails, roll numbers and private exports out of `git`, screenshots and issue reports.
The examples below use a sample term. Change the term and inputs together.

## Where to make changes

| Change                                                                           | Where it belongs                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The institute publishes a revised deadline, exam time, offering or registration. | Update the relevant term on **Semester**. MongoDB stores the shared calendar and timetable separately from verified registrations. Use the [publication checklist](semester.md) to see what each import replaces.                                                                                                                                                  |
| A course needs a name or a title changes.                                        | Use **Courses → Import CSV** for reference names, new courses and live name changes. The server starts with an empty reference list on a fresh database. A term's offerings rarely cover all historical codes. Collect missing titles from earlier workbooks and confirm disputed titles individually.                                                             |
| A department changes the BR roster.                                              | Add incoming BRs on **Students** and remove outgoing BRs one at a time. Verify course registration separately.                                                                                                                                                                                                                                                     |
| A source spreadsheet or portal changes layout.                                   | Review [the converter](../tools/academic-data.py) against saved, sanitised examples. Keep using the admin templates while fixing the reader. A source layout change alone need not change the [import formats](../server/modules/academic/columns.json).                                                                                                           |
| An academic rule changes permanently.                                            | [Shared term rules](../ui/academic.mjs) define the time zone, default boundaries, regular sessions, exam windows and five year choices. Use a future rollover override for a one-off date. [Semester estimates](../server/config/academic.js) and [programme labels](../client/src/utils/format-branch.js) are display rules. Neither confers registration rights. |

## Automatic registration checks

The [server reader](../server/services/registration-portal.js) requests the active year and session with `cid=All`. An individual refresh checks the same report and updates only the selected student.

The [table parser](../server/services/registration-table.js) reads the **Student List for All** report.
Codes containing `SA` and letter-prefixed rolls fall outside CourseHub's registration list.

**Pending** and **Approved** registrations both grant course access. **Rejected** registrations are excluded. If IITG rejects a student's last registration, CourseHub clears their current list.
If the entire roll is missing, CourseHub keeps the saved list. A pending request to drop or change a course leaves the listed course in place.

- Before the first full roster, the report must contain at least half as many students and half as many registration pairs as the previous regular term. If there is no usable previous roster, [publish a reviewed CSV](semester.md#publish-a-roster-or-correction) first.
- Once a full current roster exists, CourseHub stops the update if more than 10% of students with courses or registration pairs disappear.

## Run the converter

Use Python >=3.10. The [converter](../tools/academic-data.py) uses the standard library and the server's [CSV headings](../server/modules/academic/columns.json). PDF modes also require Poppler's `pdftotext` on the command path.

```sh
tool=tools/academic-data.py
term=2027/Jan-May
work="$HOME/coursehub-imports/2027-jan"
umask 077
mkdir -p "$work"
python3 "$tool" --help
```

### Offered courses and exam slots

Use **Semester → Configuration → Course offerings** for all course-to-slot assignments. If only a mapping of course codes and slots is available, copy those values into the full template and leave unverified fields empty. Check the preview against the published offerings before replacing the list.

```sh
python3 "$tool" offerings "$term" "$work/Jan27.xlsx" "$work/courses"
python3 "$tool" slots "$term" "$work/exam_slot_jan_may_2027.pdf" "$work/times"
```

Upload `titles.csv` under **Courses → Import CSV**. Use **Semester → Configuration** for `offerings.csv` and `slots.csv`. The converter combines repeated scopes and omits disputed names from `titles.csv`. Check those names against the workbook and review warnings before import. A conflict can leave an offering without a usable duration or slot. Check the underlying rows and assign distinct sections and IDs where necessary. Carry those IDs through registrations and exceptions. Do not infer a section from a student's degree.

The workbook reader uses the first worksheet file, `sheet1.xml`. Check additional sheets separately. Export formulas as values. The slot reader expects 14 labelled slots with two windows each. A scanned PDF, missing time or changed layout needs manual transcription and a second check.

### A detailed exam notice

```sh
python3 "$tool" notice "$term" "$work/notice.pdf" "$work/comparison" \
  --window midSem --offerings "$work/courses/offerings.csv" \
  --slots "$work/times/slots.csv"
```

Choose `midSem` or `endSem`. Without the two comparison files the command only extracts recognisable course lines. With both files it also reports differences when found. Translate confirmed changes into the **Exam exceptions** template. Neither `notice.csv` nor `differences.csv` is ready to publish.

### Registrations

Use a plain-value XLSX, a UTF-8 CSV or one complete saved HTML table. A minimal saved CSV has `roll,course`. The converter also recognises `term` and `offeringId`. To map different column names, pass `--roll-column "Student ID" --course-column "Paper Code"`.

```sh
python3 "$tool" registrations "$term" "$work/registrations.xlsx" "$work/roster"
```

An operator with permission to retrieve the complete term can request it directly instead.

```sh
python3 "$tool" registrations "$term" portal "$work/portal-roster" --authorized
```

This submits the selected year and session to the fixed [registration form](https://academic.iitg.ac.in/sso/gen/student1.jsp) (`student1.jsp`).
The manual converter ignores status columns. For a mixed-status report, prepare a reviewed export first. Keep **Pending** and **Approved** registrations and remove **Rejected** rows. Use `--roll-column "Student Roll No."` for that heading.

## Check the output

1. Read `review.json`. It records the term, source digest, export time, warnings and row counts and digests for each output. Compare counts against the issuing office's totals. A digest only identifies the file you checked.
2. Confirm the selected term, especially if the input has no term field. The two accepted forms are `YYYY/Jan-May` and `YYYY/July-Nov`.
3. Review every warning. The input limit is 32 MiB. For unsupported formats, unexpected columns or missing data, download the corresponding admin template and enter the reviewed rows. Never relabel a partial registration export as complete.
4. Upload the complete set of registration parts together. The tool keeps each student's rows in one part. Use [the semester checklist](semester.md) to inspect changes, confirm removals and verify what students see.
