# Operations

The admin portal opens on Operations. You can also open it from Directory or go to `/admin/operations`. All signed-in admins can read and download the history. CourseHub has no controls for editing or deleting entries.

## Find a change

The newest changes appear first. Times and date filters use IST. Select a row to see what changed. Use Previous and Next to move through the list and Refresh to check for new changes.

Search by person, file or folder name. For example, `graph` matches `Intro to Graph Theory.pdf`. Enter a full roll number to look up a student. Under Filters, choose **Performed by** or **Affected person** to distinguish the person making a change from the person it affected. You can also filter by action, role, course code, date range and semester.

**Download** saves either the current page or all matching operations as JSON. Both options include the details of closed rows and every page of changed entries. With no filters, all matches means the entire available history. A saved copy can contain student names, roll numbers and registration changes. It stays on your device after the entries expire in CourseHub.

## What appears

- A submission groups the files that reached CourseHub. Each file shows whether it went straight to publication or needed review. Approvals and rejections show individual results. Rejections indicate whether the reviewer left feedback. The comment stays private.
- Renames show the previous and new names. Changes to [shared folders](./course-link-logic.md) can affect several courses. A bulk deletion, course import or BR import shows totals. A partial result means some work took effect. Storage cleanup can finish after a file disappears from CourseHub.
- Account, profile and access changes include student creation, identity linking, BR grants and revocations, refresh requests and account removal. Favourites, shortcuts and feedback dismissals record the action without copying the student's selections or comments.
- [Semester](./semester.md) publications show the revision and changed entries, including registration additions, drops and offering changes. You can look up a changed registration by roll number and course code. Manual reminder changes also appear.

Operations keeps names and roles as they were at the time of the change. An invitation to someone without a student account can show their email address.

There are no entries for attempts that changed nothing, sign-ins, sign-outs, visits, device registrations or automatic course list refreshes. Routine repairs, retries, token rotation and scheduled reminders stay out of the history. Scripts and direct edits to MongoDB or storage bypass Operations.

## Storage and retention

History starts when the recording API takes over. Uploads and removal jobs already in progress at that point stay outside the history. A new review of an older submission counts as a new action.

The API requires a MongoDB replica set or sharded cluster with transaction support. Point `MONGO_URI` at a named database. Before accepting requests or starting workers, the API prepares the indexes on `auditOperations` and `auditOperationDetails` and tests a transaction across both collections. A standalone MongoDB server cannot run CourseHub.

Each covered database change commits with its record. A failed transaction leaves that part unchanged. Independent parts of a batch can still succeed. Workers update the same summary as they finish. Anyone with sufficient database privileges can alter the underlying records.

The whole entry disappears six calendar months after the original change, including any later results. MongoDB removes expired documents in the background. Backups have their own retention period. After a restore, verify both collections and their expiry indexes before reopening the service.
