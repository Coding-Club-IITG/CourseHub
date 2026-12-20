<div align="center">
  <img
    src="./docs/assets/coursehub-cover.png"
    alt="CourseHub"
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
- **File previews, downloads, folder ZIPs and shareable links**
- **Student contributions** with a review queue and approval workflow
- **Help** with page tours, common questions and private requests
- **Notifications** for replies, upload decisions and announcements
- **BR tools** for creating years and folders and managing course material
- **Administration portal** for students, BRs, courses, bulk imports, and course linking
- **Shared legacy folders** that let related course codes reuse material without duplication

## Screenshots

<table>
  <tr>
    <td align="center"><strong>Student dashboard</strong></td>
    <td align="center"><strong>Adding another course</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/student-dashboard.png"
        alt="A student's CourseHub dashboard"
      />
    </td>
    <td>
      <img
        src="./docs/assets/add-course.png"
        alt="Adding another course"
      />
    </td>
  </tr>
  <tr>
    <td align="center"><strong>Course browser and BR controls</strong></td>
    <td align="center"><strong>Student contribution flow</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/br-course-browser.png"
        alt="Course browser with BR controls"
      />
    </td>
    <td>
      <img
        src="./docs/assets/student-contribution.jpg"
        alt="Uploading files to a folder as a student"
      />
    </td>
  </tr>
  <tr>
    <td align="center"><strong>Contribution status</strong></td>
    <td align="center"><strong>Direct BR upload</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/contribution-status.jpg"
        alt="Checking pending contributions from the profile"
      />
    </td>
    <td>
      <img
        src="./docs/assets/br-upload.png"
        alt="Uploading directly as a BR"
      />
    </td>
  </tr>
  <tr>
    <td align="center"><strong>Contribution review</strong></td>
    <td align="center"><strong>Folder approval controls</strong></td>
  </tr>
  <tr>
    <td>
      <img
        src="./docs/assets/br-contribution-review.png"
        alt="Reviewing pending contributions as a BR"
      />
    </td>
    <td>
      <img
        src="./docs/assets/br-folder-approval.png"
        alt="Approving files directly from a course folder"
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
    Auth["Microsoft sign-in"]
    Storage["OneDrive via Microsoft Graph"]
    Media["ImageKit"]
    Sources["IITG notices, workbooks and authorised exports"]
    CSV["Reviewed CSV files"]

    Sources -->|Manual preparation| CSV
    CSV --> Admin
    Student --> API
    Admin --> API
    API --> Auth
    API --> DB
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
It provides the course dashboard, nested file browser, search, profile, and contribution workflows.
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

The server reads registrations from MongoDB.
Maintainers [prepare CSVs](./docs/academic-data.md) outside the app and publish them from the admin portal after registration and drop deadlines.

### Roles and Content Workflow

- **Students** can browse approved material and save shortcuts. Verified registration in a current or previous course lets them contribute to its folders.
- **BRs** can organise materials and review submissions in courses they have taken. Deleting a shared item affects every linked course.
- **Admins** manage roles, publish academic data and review contributions across courses.

Student uploads stay pending until a reviewer approves them. BR uploads to courses they manage publish directly.

## Repository Structure

```text
coursehub/
├── client/   # Student-facing React application
├── admin/    # Administration portal
├── ui/       # Shared components, styles, and assets
├── server/   # Express API, jobs, integrations, and data models
├── tools/    # Manual academic data conversion
├── docs/     # Semester workflow and implementation notes
└── ecosystem.config.js  # PM2 process definition for API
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

## Further Reading

- [Usage Guide](https://codingclub.in/blog/meet-coursehub-find-share-and-organise-course-material)
- [Semester checklist and admin imports](./docs/semester.md)
- [Academic sources and CSV tools](./docs/academic-data.md)
- [Course linking and shared-folder model](./docs/course-link-logic.md)
- [Frontend caching](./docs/frontend-caching.md)
- [Page tours, Help requests and notifications](./docs/help.md)

---

Built and maintained by [Coding Club, IIT Guwahati](https://codingclub.in).
