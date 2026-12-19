# Managing a semester

Open **Admin → Semester** and select the year and term.

[Collecting the source files](academic-data.md) · [Shared folders](course-link-logic.md)

## Before classes

1. **Calendar.** Check Academic Affairs notices. The default rollovers are 1 January and 24 July at midnight IST. To move a future rollover, enter an override in **Dates and rollover**. Clear it to restore the default. Registration and teaching dates do not advance a semester.
2. **Milestones.** Record each applicable deadline, including late registration, adjustments and half-course drops. Use the same start and end date for a single-day deadline. Continuing students may register in the preceding December or June. Record this under the term they are entering.
3. **Names.** Import the reviewed `titles.csv` under **Reference titles · all terms**. A new database starts with no reference names. Review the distinct course count and approve each replacement individually. Codes omitted from the CSV keep their reference names. Changes affect the shared reference list across all terms. A reference entry alone creates no course or folder.
4. **Course material.** If courses must be available before registration, open **Courses → Import CSV** and select only the courses to create or rename. It accepts `code,name`. A verified registration can also create a missing course. A stored title takes precedence over the reference name. Missing titles display as “Name Unavailable”. Use Courses to update an existing live title and its saved student references.
5. **Offerings and papers.** Publish course offerings, then the exam slots and reviewed exceptions. Check older group timetables and dates that have no term before reusing them. Keep copies of the reviewed inputs for recovery.
6. **People.** Import the incoming BR roster on the Students page with one `email` column. Revoke each outgoing BR explicitly. Omitting a BR from a new list leaves their role active. A BR can manage verified previous courses too.
7. **Registrations.** Prepare the complete export. Wait for rollover before publishing the new term's registrations. Students can sign in, browse approved material and add read-only shortcuts while they wait. Missing earlier terms can be imported independently.

## Choose the right timetable

Keep stable offering IDs across revisions. Calendar, offering, slot and exception uploads replace their respective lists. Include entries you want to retain, even when correcting a single row.

Use the simple two-file editor when each course has a single slot.

Use **Course offerings** for sections, programmes and half-semester courses. The offering ID identifies the exact course variant. Offerings take priority over simple course mappings. Both editors use the same slot times. Check all affected courses when replacing them.

- `full` uses both exam windows, `pre` only mid-sem and `post` only end-sem. A duration of `unknown` needs confirmation or an explicit exception.
- An assigned offering determines the student's time. With no assignment, all matching variants must agree on date, slot, start and end. Ambiguous times stay hidden.
- A `scheduled` exception gives either a slot or an explicit date and time range. For `none` or `unknown` leave those fields empty. Supply every exception you want to retain when replacing the file.
- The first common exam day drives everyone's countdown. A personal paper can start later. Clear a date to hide that countdown. A calendar import can also set these dates. Recheck them after publishing.

Before switching an existing term, compare the earlier group schedules. Enter their verified differences as offering exceptions. Earlier timings are used only until shared times or exceptions are present.

## CSV formats

Download the template from the selected action. Each row needs the same number of fields as its header, including trailing empty fields. Use UTF-8, `YYYY-MM-DD` dates and `HH:MM` times. Quote a name containing a comma. The [header definitions](../server/modules/academic/columns.json) are shared by the server and the converter.

| Import                           | First line                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Reference titles or live courses | `code,name`                                                                                   |
| Calendar milestones              | `term,scope,milestone,startDate,endDate`                                                      |
| Course offerings                 | `term,offeringId,code,programme,semester,department,specialization,section,duration,examSlot` |
| Exam slots                       | `slot,type,date,start,end`                                                                    |
| Simple course mappings           | `course,slot`                                                                                 |
| Exam exceptions                  | `offeringId,window,status,slot,date,start,end`                                                |
| Complete registrations           | `term,roll,course,offeringId`                                                                 |
| Registration corrections         | `term,roll,course,action,evidenceRef`                                                         |

Use `all` as the scope of a common exam period. The milestone names appear in the calendar form. The following fictional example moves one paper without changing the countdown.

```csv
offeringId,window,status,slot,date,start,end
section-a,midSem,scheduled,,2027-02-24,14:00,16:00
```

## Publish a roster or correction

1. Check the source, date, term, coverage and totals. The two controls are distinct students and registration pairs. A partial list supplied by a representative needs independent verification before use as a correction.
2. Upload all registration parts at once. Each multipart CSV can contain 9,999 data rows plus its header, up to 10 MiB and 16 KiB per row. The server accepts up to 16 parts and 150,000 entries, subject to a 12 MiB snapshot limit. Staged parts expire after 30 minutes. The import budget is 20 requests per minute per admin per server process. Allow room for the preview and publish requests.
3. Review additions and removals. The preview shows whether a dropped course remains available through another term. A missing whole student blocks the snapshot. Verify a final withdrawal separately and record an explicit `drop`. An empty verified record prevents older data from restoring access.
4. Confirm every removal and publish. If the preview is stale, reload and review the latest changes. Check import status before retrying a timed-out request. Verify the current list, history, an affected BR and a student with a shortcut.
5. Use `add` or `drop` with an evidence reference for an individual correction. A correction does not advance the last complete export date. Keep private evidence outside the CSV, using a case or notice reference.

## During the term

Repeat the full import after registration, late registration, adjustments, half-course registration and relevant drop deadlines. Handle verified corrections as they arrive. There is no weekly sync. Until publication, CourseHub uses the last verified records. Recheck the detailed exam notice and subsequent amendments before each exam window.

**Restore previous semester revision** restores the prior calendar, offerings and timetable together. Check the preview, especially after a later calendar edit. For older revisions, re-import the reviewed files. Correct names individually. For enrollments, reconcile against the latest withdrawals before importing a replacement. Restoring a semester does not roll back registrations or names.
