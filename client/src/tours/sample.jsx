import { useState } from "react";
import { createPortal } from "react-dom";
import { getSubtreeFileCount } from "../utils/folder-utils";
import Container from "../components/container";
import Dropdown from "../components/ui/dropdown";
import { PreviousCourses } from "../screens/dashboard";
import CourseCard from "../screens/dashboard/components/course-card";
import { getColors } from "../utils/colors";
import { CourseLayout } from "../screens/browse";
import { FolderCard } from "../screens/browse/components/browse-folder";
import {
  FolderHeader,
  AddFolderButton,
} from "../screens/browse/components/folder-info";
import {
  YearRows,
  NewYearButton,
} from "../screens/browse/components/year-info";
import { FileCard } from "../screens/browse/components/file-display";
import { FavouriteStar } from "../favourites/star";
import FrontBanner from "../screens/profile/components/profile-banner";
import ContributionCard from "../screens/profile/components/contributions/contribution-card";
import { RejectionCard } from "../screens/profile/components/contributions/rejections";

const course = { code: "CS201", name: "Data Structures" };
const courses = [course, { code: "MA201", name: "Mathematics III" }];
const student = {
  name: "Mira Das",
  semester: 3,
  degree: "BTech",
  department: "Computer Science and Engineering",
  courses,
};
const notes = {
  name: "Stacks and queues.pdf",
  contributor: student.name,
  size: 123000,
  isVerified: true,
};
const pending = { ...notes, name: "Example notes.pdf", isVerified: false };
const at = "2026-09-14T12:00:00+05:30";
const feedback = {
  name: "Week 1.pdf",
  at,
  courseCode: course.code,
  reason: "Page 2 is missing. Please upload the complete file.",
  parentFolder: "example",
};
const folders = [
  {
    _id: "notes",
    name: "Lecture Notes",
    childType: "File",
    children: [notes, pending],
  },
  { _id: "papers", name: "Past Papers", childType: "File", children: [notes] },
];
const years = ["2025", "2026"].map((name) => ({
  _id: name,
  name,
  childType: "Folder",
  children: folders,
}));

function Previous() {
  const [open, setOpen] = useState(false);
  return (
    <PreviousCourses
      groups={[
        {
          semester: 2,
          year: 2026,
          courses: [{ code: "CS101", name: "Introduction to Computing" }],
        },
      ]}
      open={open}
      setOpen={setOpen}
    />
  );
}

function Submission({ br, verified = false }) {
  return (
    <ContributionCard
      courseCode={course.code}
      uploadDate={at}
      file={verified ? notes : pending}
      isBR={br}
    />
  );
}

function ExampleFile({ br, mobile, review = false }) {
  return (
    <FileCard
      file={review ? pending : notes}
      star={!review && <FavouriteStar name="Stacks and queues" saved={false} />}
      canManage={br && !mobile}
      pending={review}
    />
  );
}

function Inline({ target, br, mobile, readOnly }) {
  const slot = (name) =>
    document.querySelector('[data-tour-slot="' + name + '"]');
  function mount(container, element) {
    return container ? createPortal(element, container) : null;
  }
  switch (target) {
    case "courses":
      return mount(
        document.querySelector('[data-tour="courses"]'),
        <CourseCard {...course} color={getColors(0)} />,
      );
    case "previous":
      return mount(slot("previous"), <Previous />);
    case "file":
    case "pending":
      return mount(
        slot("items"),
        <ExampleFile
          br={br && !readOnly}
          mobile={mobile}
          review={target === "pending"}
        />,
      );
    case "folder":
      return mount(
        slot("items"),
        <FolderCard name="Lecture Notes" fileCount={1} />,
      );
    case "years":
      if (mobile)
        return mount(
          slot("year"),
          <Dropdown
            label="Year"
            value={years[1].name}
            options={years.map(({ name }) => ({ value: name, label: name }))}
          />,
        );
      return mount(
        document.querySelector('[data-tour="years"]'),
        <YearRows course={years} currYear={1} />,
      );
    case "add-folder":
      return mount(slot("actions"), <AddFolderButton />);
    case "contribution":
    case "review":
      return mount(slot("submissions"), <Submission br={br} />);
    case "rejected":
      return mount(slot("submissions"), <RejectionCard row={feedback} />);
    default:
      return null;
  }
}

function PracticeProfile({ br }) {
  return (
    <>
      <FrontBanner sample={{ ...student, isBR: br }} />
      <Container color="light">
        <div className="c_content">
          <div className="sub_head">
            <h2 className="page-label">
              {br ? "Pending Contributions" : "Your Contributions"}
            </h2>
          </div>
          <Submission br={br} />
          {!br && (
            <>
              <Submission verified />
              <RejectionCard row={feedback} />
            </>
          )}
        </div>
      </Container>
    </>
  );
}

function PracticeCourse({ page, mobile, br }) {
  const files = page === "files";
  const folder = files ? folders[0] : years[1];
  const yearPanel = (
    <div>
      <div data-tour="years" className="year-content">
        <YearRows course={years} currYear={1} isBR={br} canManage={br} />
      </div>
      {br && (
        <div className="year-content year add-year">
          <NewYearButton />
        </div>
      )}
    </div>
  );
  return (
    <CourseLayout
      isMobile={mobile}
      user={{ ...student, isBR: br }}
      code={course.code}
      currYear={1}
      allYears={years}
      yearPanel={yearPanel}
    >
      <FolderHeader
        isBR={br}
        courseCode={course.code}
        name={folder.name}
        path={files ? "CS201/2026/Lecture Notes" : "CS201/2026"}
        folderId={folder._id}
        totalSubtreeFiles={getSubtreeFileCount(folder, br)}
        canDownload={files}
        isMobileView={mobile}
        parent={files ? years[1] : null}
      />
      <div className="files">
        {files ? (
          <>
            <ExampleFile br={br} mobile={mobile} />
            {br && <ExampleFile br mobile={mobile} review />}
          </>
        ) : (
          folders.map((item) => (
            <FolderCard
              key={item._id}
              name={item.name}
              fileCount={getSubtreeFileCount(item, br)}
            />
          ))
        )}
      </div>
    </CourseLayout>
  );
}

// Keep the Help navigation and return to the same Go button when practice ends
export default function Sample({ replay, ...props }) {
  if (!replay) return <Inline {...props} />;
  const host = document.querySelector(".help-page")?.parentElement;
  if (!host) return null;
  return createPortal(
    <main className="tour-sample" inert>
      {props.page === "profile" ? (
        <PracticeProfile br={props.br} />
      ) : (
        <PracticeCourse {...props} />
      )}
    </main>,
    host,
  );
}
