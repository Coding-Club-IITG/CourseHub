# People, courses and materials

Use the approved environment's admin portal. Check the current labels in `admin/src/app.jsx` and `admin/src/components/sidebar.jsx`. Treat each write below as a proposal until the caller has seen the effect and approved it. The portal's confirmation dialog is separate from that decision.

## Students and Branch Representatives

**Students** searches by name or roll. **BRs only** also searches email and includes people who haven't signed in. Check the right institutional identity privately. **Current courses** reads the active registration record.

With sync enabled, **Refresh registrations** reads the whole IITG term and applies changes to the selected student. Explain possible additions, drops and access changes before requesting approval. Check the resulting badges and Operations. With sync off, **Refresh lists** only requests a reload of current and previous lists on the next visit.

A triangle on the BR badge means the last successful check omitted that person. CourseHub kept their list and role. Verify any final withdrawal through [Semester](semester.md). A pending invitation has no student record to refresh.

For a handover, compare the approved incoming and outgoing roster with existing BRs. Distinguish new grants, existing BRs, changed emails, unresolved identities and removals. Check **Courses → Without BR** and any coverage errors. Coverage depends on a matching active account and verified current or prior course. A representative may manage earlier courses too.

- **Students → Add BRs** accepts one email or a UTF-8 CSV headed `email`. Verify each intended person, normalise case and surrounding spaces, remove repeated entries in the proposal and reconcile counts. Email format alone doesn't prove eligibility. **Submitting this roster grants access immediately.** There is no server preview. Show the caller the proposed additions first.
- Invalid rows block validation. A valid upload can still return added, existing, duplicate or failed rows. Check the actual result for each row. Reconcile before retrying failures. Omission never revokes access. Propose **Remove BR** individually for confirmed departures. Verify the new registry, coverage and actual management scope.
- **Delete student** signs them out, disables access, clears inbox and Help data, revokes BR status and removes the profile. Approved files can remain. It doesn't edit the institute roster or permanently bar future sign-in. Check for partially completed cleanup before considering a retry. Explain the loss and lower-impact options. Never use deletion as a refresh.

Check `server/modules/student`, `server/modules/br` and `server/modules/course/entitlement.js`.

## Choose the right course change

| Intent                                            | Action and consequences                                                                                                                                                                                                                                                          |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provide a name wherever one is missing            | **Courses → Import CSV → Update reference names** uses `code,name` with a source and date. Reference names apply across terms. Omitted codes stay. Existing saved names take precedence.                                                                                         |
| Create an actual library entry                    | Review the missing codes under **Create missing courses**. This creates courses with folders for the **current** year. A verified registration can instead create an absent course for its registration year. Existing courses do not automatically gain new years.              |
| Fill or change stored names                       | **Update existing courses** fills missing names. Approve reference and live conflicts separately, by row. A live change propagates to saved lists. Check for partial results even if the reference update succeeded.                                                             |
| One course changed its code                       | Edit its code and name in **Courses**. Verify the official identity, duplicate codes and reservations. A rename reserves the former code as an alias, updates folder memberships, submissions and saved lists. Check old and new links, registrations and displayed titles.      |
| Two distinct codes should share existing material | Use **Course linking** after verifying the direction, content and scope below. Registrations remain separate.                                                                                                                                                                    |
| Stop listing a course                             | **Retire** reserves the code, removes saved list references and deletes exclusive content. Surviving shared material remains under other codes. Preview exclusive and preserved counts, affected users and links. Confirm the actual intent and recovery limits with the caller. |

See `server/modules/course/{course-import,alias,retirement,registered-catalogue}.js` and `server/modules/admin/admin-dashboard.controller.js`.

## Links, years and deletion

Read `docs/course-link-logic.md`. For an unexpected relationship inspect both codes, original request, Operations, year and folder IDs, and sample files. Decide whether the problem is a copied URL, alias, shared branch or misplaced material.

1. Verify the **old source → new target**. Source must exist. Target may be created if available. Use **Course linking → CSV upload** for an impact preview even for a single pair. The manual link action commits directly. Use two columns, e.g. `oldCode,newCode` followed by `CS101,CSN101`. Header is optional. Reconcile every intended pair with preview results because incomplete rows can be skipped.
2. Compare roots by ID. Existing roots are skipped. An unused same-name target branch can be removed. A populated, shared or otherwise referenced match can leave two same-labelled years. Explain the replacement counts and conflicts. Linking shares existing years, including subsequent edits within those branches. Independently added later years stay separate.
3. After approval of the preview, apply only the reviewed pairs. Reconcile successes, unchanged pairs, failures and dependencies. Review skipped pairs separately. Verify both courses in fresh views and compare IDs and a file. A reverse link does not undo a link. For incorrect sharing, preserve IDs and propose a reviewed repair with an impact assessment.
4. A BR can use **Add Year** for a managed course. Standard folders include Exams, Lectures, Assignments and Resources. For a new folder choose whether it contains folders or files. Verify the parent and any linked codes. For bulk year creation see [maintenance](maintenance.md).
5. **Deleting a shared item removes it across every linked course.** Inspect the current impact preview, affected courses, counts and revision. Check retention and recovery before asking for approval. A change since preview requires a fresh review. Never delete a branch just because labels match. A storage identity conflict needs investigation. The database change can finish before storage cleanup.

## Contributions

Use **Pending approvals** across courses or open **Courses → course → submissions**. BR reviewers work in Profile or the eligible folder. Ask the caller what to approve, reject or leave pending. Check the actual content of each file, course, year, destination, relevance, readability, completeness, duplicates, sensitive information and permission to share. Never infer approval from the filename alone. If safe inspection is unavailable, leave it pending and explain why.

The review queue pages by file, so a submission can span pages. Check the pending subset, especially with already published siblings. Review up to 40 distinct pending files from one submission. A rename, intervening review or changed destination can invalidate the selection. Explain why any rejection is appropriate and offer a concrete improvement, for example “Page 3 is missing. Please include it in the same PDF and retry.” Use at most 500 characters and no links.

Verify the affected files in the queue and destination. Check skipped IDs on partial results (207). A 202 can mean cleanup remains queued. Reconcile with Operations and the student's status where permitted. Feedback and Retry depend on the uploader and original destination being identifiable. See `server/modules/contribution/{queue,review,feedback}.js` and `server/modules/file/removal.js`.

## Announcements

Use **Announcements** for a genuine shared update. Keep individual cases in Help. Draft a title (up to 120 characters), a clear action or deadline in the body (up to 2,000), the audience (everyone or BRs) and a final visible date, today or later in IST. Give the caller the exact draft and ask who should receive it and whether to publish. Check active notices for duplicates before publishing. The notice expires at the next midnight after its final day. BR visibility follows current membership.

Check the active list and intended visibility. Withdrawal removes the active content and read receipts. For a correction, propose withdrawal and a replacement explicitly. On an uncertain response check the published list before trying again. See `server/modules/notifications/announcements.js`.
