<div align="center">
  <img
    src="./docs/assets/coursehub-cover.png"
    alt="CourseHub sign-in page with the Microsoft sign-in button"
  />
</div>

<h1 align="center">CourseHub</h1>

<p align="center">
  IIT Guwahati's shared academic library
</p>

<p align="center">
  <a href="https://coursehub.codingclub.in"><strong>Open CourseHub</strong></a>
  ·
  <a href="https://codingclub.in/blog/meet-coursehub-find-share-and-organise-course-material">Read the guide</a>
</p>

CourseHub brings IIT Guwahati's scattered course material into one organised, searchable library.
Students can browse resources by course and year, preview or download files, and contribute resources for their peers.

Branch Representatives (BRs) maintain the structure for their assigned courses and review student contributions before publication.
An administration portal supports student, BR, course, and content management across the platform.

## Features

- **Course-based library** organised as `Course → Year → Folder → File`
- **Microsoft sign-in** using IIT Guwahati institutional accounts
- **Current and previous courses** from verified registrations
- **Exam schedules** with shared countdowns and course-specific times
- **Course search and add courses** for material outside the current list
- **File previews, downloads, folder ZIPs, favourites and shareable links**
- **Student contributions** with a review queue and approval workflow
- **Help** with page tours, common questions and private requests
- **Notifications** for replies, upload decisions and announcements
- **BR tools** for creating years and folders and managing course material
- **Administration portal** for students, BRs, courses, bulk imports, and course linking
- **Shared legacy folders** that let related course codes reuse material without duplication

## Screenshots

<table>
  <tr>
    <td align="center" width="50%"><strong>Student dashboard</strong></td>
    <td align="center" width="50%"><strong>Page tours</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/student-dashboard.png"
        alt="Student dashboard"
      />
    </td>
    <td>
      <img
        src="./docs/assets/dashboard-tour.png"
        alt="The dashboard tour highlighting My Courses"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Exam schedule</strong></td>
    <td align="center" width="50%"><strong>Files on mobile</strong></td>
  </tr>
  <tr>
    <td align="center">
      <img
        src="./docs/assets/exam-schedule.png"
        alt="The Exams sidebar"
        width="240"
      />
    </td>
    <td align="center">
      <img
        src="./docs/assets/mobile-files.png"
        alt="Previous year papers with course and year selectors on a phone"
        width="251"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Adding another course</strong></td>
    <td align="center" width="50%"><strong>Student contribution</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/add-course.png"
        alt="Finding a read-only course by code"
      />
    </td>
    <td>
      <img
        src="./docs/assets/student-contribution.jpg"
        alt="A quiz paper ready to submit for review"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Help and requests</strong></td>
    <td align="center" width="50%"><strong>Notifications</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/help.png"
        alt="Page tours, common questions and a private Help request"
      />
    </td>
    <td>
      <img
        src="./docs/assets/notifications.png"
        alt="An admin reply, upload decisions and an announcement"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Contribution status</strong></td>
    <td align="center" width="50%"><strong>BR contribution review</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/contribution-status.jpg"
        alt="Pending, rejected and verified submissions with feedback and Retry"
      />
    </td>
    <td>
      <img
        src="./docs/assets/br-contribution-review.png"
        alt="Pending files with Approve and Delete controls"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Course browser and BR controls</strong></td>
    <td align="center" width="50%"><strong>Reviewing files in a folder</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/br-course-browser.png"
        alt="Years, folders and BR controls for a course"
      />
    </td>
    <td>
      <img
        src="./docs/assets/br-folder-approval.png"
        alt="A pending upload beside published papers in the BR view"
      />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%"><strong>Direct BR upload</strong></td>
    <td align="center" width="50%"><strong>Feedback for the uploader</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/br-upload.png"
        alt="Two lecture slides selected for upload by a BR"
      />
    </td>
    <td>
      <img
        src="./docs/assets/br-feedback.png"
        alt="A BR explaining which page is missing before rejecting a scan"
      />
    </td>
  </tr>
</table>

## System Architecture

```mermaid
graph LR
    Student["Student app"]
    Admin["Admin portal"]
    API["CourseHub API"]
    DB["MongoDB"]
    Jobs["Background worker"]
    Redis["Redis"]
    Discord["Discord webhook"]
    Auth["Microsoft sign-in"]
    Storage["OneDrive via Microsoft Graph"]
    Media["ImageKit"]
    Sources["IITG notices, workbooks and authorised exports"]
    Roster["IITG registration form"]
    CSV["Reviewed CSV files"]

    Sources --> CSV
    CSV --> Admin
    Student --> API
    Admin --> API
    API --> Auth
    API --> DB
    API -->|Student refresh| Roster
    API -->|Request limits and telemetry| Redis
    Jobs --> DB
    Jobs -->|Weekly check| Roster
    Jobs -->|Optional alerts| Discord
    Jobs --> Storage
    Jobs --> Media
    API --> Storage
    API --> Media
    Student -->|Signed thumbnail| Media
```

<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Redux-593D88?style=for-the-badge&logo=redux&logoColor=white" alt="Redux" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-404D59?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Microsoft_Azure-0078D4?style=for-the-badge&logo=microsoftazure&logoColor=white" alt="Microsoft Azure" />
</p>

### Student Client

The student-facing application is built with React, Vite, Redux, React Router, and SCSS.
It provides the course dashboard, nested file browser, search, favourites, profile, and contribution workflows.
Course trees are cached in the browser to make repeated navigation faster and reduce redundant API requests.

### Administration Portal

The separate administration portal uses React, Vite, and Tailwind CSS.
Admins manage students, BRs, course links and pending contributions.
They also answer Help requests and publish announcements for everyone or just BRs.
The [Semester page](./docs/semester.md) handles calendar dates, registration changes, course names and exams.

### Backend

The Node.js and Express API owns authentication, authorization, course and file metadata, contribution review, and administration workflows.
MongoDB stores the application data, while Microsoft Graph and OneDrive provide file storage and delivery.
CourseHub signs approved thumbnail URLs for 5 minutes.
Pending material requires a permission check. Background workers handle unfinished uploads, file removal and thumbnail repairs.

Maintainers [prepare CSVs](./docs/academic-data.md) outside the app and publish them from the admin portal at milestones.
With [registration sync](./docs/semester.md#current-registrations) enabled, CourseHub automatically syncs on a weekly basis.

### Roles and Content Workflow

- **Students** can browse approved material, add courses, save favourites, and submit files.
- **BRs** can organise materials and review submissions in courses they have taken.
- **Admins** manage roles, publish academic data and review contributions across courses.

Student uploads stay pending until a reviewer approves them. BR uploads to courses they manage publish directly.

## Repository Structure

```text
coursehub/
├── client/              # Student-facing React application
├── admin/               # Administration portal
├── ui/                  # Shared components, styles, and assets
├── server/              # Express API, jobs, integrations, and data models
├── tools/               # Academic data tools
├── skills/chad/         # CourseHub admin skill
├── docs/                # Semester workflow and implementation notes
└── ecosystem.config.js  # PM2 definitions for the API and background worker
```

## Local Setup

### Prerequisites

- Node.js 24 (`nvm use`)
- npm
- MongoDB with transaction support
- A Microsoft Entra application and Microsoft Graph access
- A OneDrive folder for course material
- ImageKit credentials for permanent thumbnails

### 1. Backend

The API must be running before either frontend can load live data.

```bash
cd server
cp .env.example .env
npm ci
npm run dev
```

Configure the values documented in `server/.env.example`.

### 2. Student Client

```bash
cd client
cp .env.example .env
npm ci
npm run dev
```

Set `VITE_API_BASE_URL` to the local API origin.

### 3. Administration Portal

```bash
cd admin
cp .env.example .env
npm ci
npm run dev
```

Set `VITE_API_BASE_URL` to the same API origin used by the student client.

## Development

After installing dependencies and configuring `.env` in each app, run `npm ci` once at the repository root.
Run `npm run dev` from the root to start the admin portal, student client, and API together.

### Formatting

Use `npm run format:check` to check the repository or `npm run format` to rewrite supported files.

### Assets

- Keep shared fonts and assets in `ui/assets/`.
- Put reusable student client icons in `client/src/assets/icons/`. Reference them with `@/assets/icons/`.
- Keep screen-specific artwork alongside its component.

### Verification

Run the relevant checks before opening a pull request:

```bash
# Student client
npm --prefix client run build

# Administration portal
npm --prefix admin run lint
npm --prefix admin run build
```

### Workflow

- **`dev`** is the active development branch. Open feature and fix pull requests against it.
- **`prod`** reflects the deployed application and is updated after changes are considered stable.

## Chad (CourseHub Admin)

[Chad](./skills/chad/SKILL.md) helps administrators investigate student requests, prepare and review semester CSVs, and maintain CourseHub. It explains what went wrong, recommends a solution and waits for your approval before making changes.

You can use Chad directly without any setup.

> Use skills/chad/SKILL.md to investigate why a BR can't upload to a course.

### Skill discovery

Run these commands once from repo root:

```sh
mkdir -p .agents/skills
ln -s ../../skills/chad .agents/skills/chad
```

- [Codex](https://developers.openai.com/codex/skills/) - Use `$chad`.
- [Antigravity](https://antigravity.google/docs/skills/) - Use `/chad`.

## Further Reading

- [Usage Guide](https://codingclub.in/blog/meet-coursehub-find-share-and-organise-course-material)
- [Semester checklist and admin imports](./docs/semester.md)
- [Academic sources and CSV tools](./docs/academic-data.md)
- [Course linking and shared-folder model](./docs/course-link-logic.md)
- [Frontend caching](./docs/frontend-caching.md)

---

Built and maintained by [Coding Club, IIT Guwahati](https://codingclub.in).
