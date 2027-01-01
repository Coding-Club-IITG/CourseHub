# Opening a course in the student app

Course trees live in `fileBrowser.allCourseData` in Redux for the current page session. Following a link within the app can reuse a tree. A page reload starts a new in-memory cache.

| Navigation                              | What the student sees                                             | Request                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Direct course link after a reload       | The session check can supply the first tree.                      | `/api/user?course=…` can include `initialCourse`. A missing tree still needs a course request. |
| First visit to a different course       | The browser loads that course.                                    | One tree on a cache miss.                                                                      |
| Dashboard return to a cached course     | The saved tree appears before paint, including an empty course.   | No blocking tree refresh.                                                                      |
| Sidebar navigation with `refreshCourse` | The saved tree stays visible while the client checks for changes. | Refresh the selected course in the background when cached.                                     |

[findCachedCourse](../client/src/utils/course-cache.js) normalises the code and looks for the newest entry matching the course code or the alias used to request it. A tree needs a `children` array. An empty array counts as a hit. A course name on a dashboard card is insufficient.

## Changes and stale responses

The [browser screen](../client/src/screens/browse/index.jsx) reads the cache in a layout effect. It checks whether the view and session are still current before accepting a response. A refresh that started with an older tree must not overwrite a newer edit. Updates to shared folders can invalidate snapshots of other linked courses. The next visit loads those trees again.

A cached view only controls rendering. The API checks permissions on operations such as opening a pending file, reviewing a contribution or modifying a folder. Approved thumbnail links expire after five minutes. Their expiry is independent of the course tree.

## Session boundaries

The client keeps course trees in memory. [Session handling](../client/src/utils/session.js) sends a session change through `BroadcastChannel` or a temporary storage event. A different session tag, logout in another tab or a page restored from the browser's back-forward cache triggers a reset and reload. A 401 or a 403 reporting lost authentication or BR access can do the same.

## Tours and notifications

The private `/api/user` response includes completed tour sections, including when it supplies `initialCourse`. The client loads the guide only when a section starts. The [Help picker](../client/src/screens/help/picker.jsx) reuses complete folder levels. If a level is missing or truncated, it requests the folder names and IDs without opening a course or replacing the cached tree.

The bell checks the unread count on sign-in, on visits to Help or Profile and when the tab becomes visible. Opening the panel fetches the list and its count. On later opens the first page appears immediately while that request runs. The [notification provider](../client/src/components/notifications/index.jsx) keeps only the first page in memory for the current session. Reading a notification updates the saved list. Older pages and announcement bodies are discarded on close. Switching courses and folders should trigger neither request.

## Check a regression

In the browser network panel, keep the request log and filter for API traffic. Open course A, then B, then A from the dashboard. Compare the time from click until folders respond. Watch for a blank screen or a loading indicator on the second visit to A. Repeat through the sidebar and a direct link. Try an empty course, a large course, an alias and an edit in a shared folder. Separate tree requests from thumbnail loads and the initial session check.

## Registration lists and contribution history

Current and previous courses refresh independently. The dashboard shows loading or retry controls until each request succeeds. A saved history remains visible during a refresh. Only refreshed registrations or lists that the server considers current enable contribution controls.

The profile and current list responses include `hasRegistrationRoster`. The dashboard uses it to distinguish a pending first roster from an empty individual list.

A registration or offering change updates the term version. Cached lists for that term refresh on subsequent visits. Other server processes check for updated versions every 30 seconds.

The profile requests up to 40 contributions per page, newest first, from `GET /api/contribution/`. To load the next page, pass the `X-Next-Cursor` response header as `?before=…`. A missing header ends the list.

## File favourites

The session includes up to 100 CourseHub file IDs and a revision. Browse uses that list to show stars on approved files, including files in read-only courses. Shared copies of the same file use one star. Course trees contain no personal favourite state.

The dashboard skips the section and its request when the list is empty. With saved files, it loads current names and folders from `GET /api/user/favourites` on each visit. The client applies changes immediately, ignores older replies and checks the list again after a lost response.
