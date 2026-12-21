# Linking courses and sharing folders

Use **Admin → Course linking** when two course codes should show the same material. For example, if a department introduces a new code, students can still use the old papers under either course. The two registration lists stay separate.

## What the preview means

For CSV uploads, preview the entire file first. Only pairs marked ready can be linked. Changing the file or course data requires another preview. If an earlier link changes the folders a later pair would share, the later pair is skipped. Review skipped pairs in a new upload.

Choose the old course as the source and the new code as the target. The source must exist. CourseHub can create the target if the code is available. A retired code or an alias can still be reserved.

The [link operation](../server/modules/course/link.js) compares year folders by ID first. It skips a root already attached to the target. For each new root it checks the source membership of the whole branch. A missing membership stops the operation so an admin can inspect the inconsistent records.

| What the target already has                                     | What happens on confirmation                                                                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| No year with that name                                          | CourseHub adds the source root.                                                                                               |
| An unused year with that name                                   | CourseHub removes the empty target branch and attaches the source root. The preview counts all folders that would be removed. |
| A populated, shared or otherwise referenced year with that name | The preview flags a conflict. Both year folders remain available under the target, even if the labels match.                  |
| A different year                                                | It stays attached to the target.                                                                                              |

Year names are compared after trimming whitespace and ignoring case. An empty branch can be removed only if every folder belongs exclusively to the target, the branch contains no files and there are no other root, parent or contribution references.

## What changes for users

The two courses point to the same year ID. Each folder in that branch gains the target code in `courses`. The files keep their IDs and OneDrive objects. A rename or an upload in that branch appears under both courses. Only the roots selected at link time are shared. Later years created separately stay separate.

A student can contribute through a verified current or previous registration. A BR can manage material in a shared folder through any applicable verified course. Adding a shortcut grants no management rights. Linking material leaves role assignments and registrations unchanged.

**Deleting a shared file or folder removes it everywhere.** Check every affected code in the preview. A BR who manages one linked course can remove the shared item even without access through the others.

[Retiring a course](../server/modules/course/retirement.js) has a different effect. It removes that course from lists and reserves its code against automatic recreation. Shared material survives under the remaining courses. Check the counts of exclusive files to delete and shared files to keep before confirming.

Folder deletion and course retirement commit their database changes and cleanup jobs together. A storage identity conflict cancels the whole change. Investigate duplicate references before retrying. Storage cleanup runs after the database commit.

## Check a link

Open both courses and compare the year and folder IDs. Check one approved file in each view. Reopen the preview to confirm that an already attached root is skipped. Inspect matching year labels by ID before cleaning anything up. The [browser cache](frontend-caching.md) can hold a separate snapshot for each course.
