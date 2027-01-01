# Managing a semester

Open **Admin → Semester** and select the year and term.

**Reminders** shows what needs attention. **Configuration** holds the editors and published records.
The sidebar counts tasks due today or overdue across the current and next regular semester.
Select an older term to review its outstanding work.

## Before classes

1. **Calendar.** Check Academic Affairs notices. The default rollovers are 1 January and 24 July at midnight IST. To move a future rollover, enter an override in **Dates and rollover**. Clear it to restore the default. Registration and teaching dates do not advance a semester.
2. **Milestones.** Record each applicable deadline, including late registration, adjustments and half-course drops. Use the same start and end date for a single-day deadline. Continuing students may register in the preceding December or June. Record this under the term they are entering.
3. **Names.** Open **Courses → Import CSV** and choose the reviewed `titles.csv`. Leave **Update reference names** selected and enter the source and date. These names apply across semesters wherever a course has no saved name. Omitted codes keep their names.
4. **Course material.** Select **Create missing courses** only if every new code in the file needs a course and folders for the current year. Otherwise, verified registrations can create them later. **Update existing courses** fills missing names. Approve each replacement separately for the reference list and the live course. A live rename also updates saved student course names.
5. **Offerings and papers.** Publish course offerings, then the exam slots and reviewed exceptions. Keep copies of the reviewed inputs for recovery.
6. **People.** Import the incoming BR roster on the Students page with one `email` column. Revoke each outgoing BR explicitly. Omitting a BR from a new list leaves their role active. A BR can manage verified previous courses too.
7. **Registrations.** Check whether automatic registration sync is enabled. For manual imports, prepare the complete export and wait for rollover before publishing. Students can sign in, browse approved material and add read-only shortcuts while they wait. Import missing earlier terms separately.

Use the optional `courseSelection` milestone for online course selection, even when it closes during the previous term. Use `discrepancy` for the deadline to report registration errors. Both create manual checks on the end date.

## Add missing year folders

Existing courses keep their folders at rollover. A BR can use **Add Year** for one course. For a batch, run the maintenance script manually.

A course needs a registration in the year being added.

```sh
node --env-file=server/.env server/scripts/populate-empty-courses.js
```

Use `--year` and `--course` to narrow the selection. Both flags can be repeated. For example, preview one course and then apply the same selection.

```sh
node --env-file=server/.env server/scripts/populate-empty-courses.js --year 2026 --course DA2121
node --env-file=server/.env server/scripts/populate-empty-courses.js --year 2026 --course DA2121 --apply
```

## Publish exam times

Keep stable offering IDs across revisions. The converter and server generate IDs from the same term, code, programme, semester, department, specialization and section. For an existing scope, a blank or generated ID retains the published ID. Use the IDs in the preview for assignments and exceptions.

To clear the last exam exception, upload the events template with just the header. Review the listed removals, confirm the count and publish. This leaves slots, offerings and registrations intact.

Calendar, offering, slot and exception uploads replace their respective lists. Include entries you want to retain, even when correcting a single row.

In **Course offerings**, keep all ten columns. Only `code` is required. A blank term uses the selected semester. For a course that uses slot A in both exam periods, enter `full` and `A`. Leave the duration or slot empty if you cannot verify it.

Use a separate row for each programme or section with a different schedule. A blank `offeringId` reuses the published ID for the same course, programme, semester, department, specialisation and section. New variants get an ID in the preview. Use that ID for registrations and exceptions.

**Exam slots** sets the times shared by all courses in a slot. **Exam exceptions** handles individual changes. Replace the example rows in each template before uploading. Assign slots through course offerings.

- `full` uses both exam windows, `pre` only mid-sem and `post` only end-sem. A duration of `unknown` needs confirmation or an explicit exception.
- An assigned offering determines the student's time. With no assignment, all matching variants must agree on date, slot, start and end. Ambiguous times stay hidden.
- A `scheduled` exception gives either a slot or an explicit date and time range. For `none` or `unknown` leave those fields empty. Supply every exception you want to retain when replacing the file.
- The first common exam day drives everyone's countdown. A personal paper can start later. Clear a date to hide that countdown. A calendar import can also set these dates. Recheck them after publishing.

## CSV formats

Download the name template from **Courses → Import CSV**. The other templates are under **Semester → Configuration**. Each row needs the same number of fields as its header, including trailing empty fields. Use UTF-8, `YYYY-MM-DD` dates and `HH:MM` times. Quote a name containing a comma. The [header definitions](../server/modules/academic/columns.json) are shared by the server and the converter.

| Import                           | First line                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Reference titles or live courses | `code,name`                                                                                   |
| Calendar milestones              | `term,scope,milestone,startDate,endDate`                                                      |
| Course offerings                 | `term,offeringId,code,programme,semester,department,specialization,section,duration,examSlot` |
| Exam slots                       | `slot,type,date,start,end`                                                                    |
| Exam exceptions                  | `offeringId,window,status,slot,date,start,end`                                                |
| Complete registrations           | `term,roll,course,offeringId`                                                                 |
| Registration corrections         | `term,roll,course,action,evidenceRef`                                                         |

Use `all` as the scope of a common exam period. The milestone names appear in the calendar form. The following fictional example moves one paper without changing the countdown.

```csv
offeringId,window,status,slot,date,start,end
section-a,midSem,scheduled,,2027-02-24,14:00,16:00
```

## Current registrations

With [sync enabled](academic-data.md#automatic-registration-checks), the jobs process checks IITG at rollover and every Monday at 11 pm IST. After downtime it catches up on the latest due check.

Open **Operations** and filter by **System** for scheduled checks. If a check fails, CourseHub keeps the saved lists and retries after 15 minutes, then an hour after the second failure. A third failure triggers an alert.

For one student, expand their row under **Students** and choose **Refresh registrations**. CourseHub [checks the full report](academic-data.md#automatic-registration-checks) before updating that student's current courses. With sync off, **Refresh lists** only requests that reload.

- When IITG lists a student, CourseHub includes **Pending** and **Approved** registrations and excludes **Rejected** ones. It keeps valid offering IDs for courses the student still takes.
- When IITG omits a student entirely, CourseHub keeps their courses and assignments. A triangle on the **BR** badge flags this.
- Verify a final withdrawal separately. A later check can reverse a manual correction if the source still disagrees.

## Publish a roster or correction

1. Check the source, date, term, coverage and totals. The two controls are distinct students and registration pairs. A partial list supplied by a representative needs independent verification before use as a correction.
2. Upload all registration parts at once. Each multipart CSV can contain 9,999 data rows plus its header, up to 10 MiB and 16 KiB per row. The server accepts up to 16 parts and 150,000 entries, subject to a 12 MiB snapshot limit. Staged parts expire after 30 minutes. Each admin has 20 import requests per minute across all API workers. Allow room for the preview and publish requests.
3. Review additions, removals and offering reassignments. Check the previous and new offering IDs and any changes to exam times. A blank assignment may remove a confirmed time if sections disagree. The preview shows whether a dropped course remains available through another term.
4. Confirm every removal and publish. If the preview is stale, reload and review the latest changes. Check import status before retrying a timed-out request. Verify the current list, history, an affected BR and a student with a shortcut.
5. Use `add` or `drop` with an evidence reference for an individual correction. A missing whole student blocks a snapshot. Verify a final withdrawal separately and publish a `drop` using the exact registered code, even if it has since been retired. Then preview the complete snapshot again. An empty verified record prevents older data from restoring access. A correction does not advance the last complete export date. Keep private evidence outside the CSV, using a case or notice reference.

## During the term

With sync off, repeat the full import after registration, late registration, adjustments, half-course registration and relevant drop deadlines. Handle verified corrections as they arrive. Recheck the detailed exam notice and subsequent amendments before each exam window.

**Restore previous semester revision** restores the prior calendar, offerings and timetable together. Check the preview, especially after a later calendar edit. For older revisions, re-import the reviewed files. Correct names individually. For enrollments, reconcile against the latest withdrawals before importing a replacement.
