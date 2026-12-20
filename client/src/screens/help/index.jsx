import NavBar from "../../components/nav-bar";
import Footer from "../../components/footer";
import "./styles.scss";

const answers = [
  [
    "Why is my course missing?",
    "Check Previous Courses first. For a course outside your registration, use Add Course under Others.",
  ],
  [
    "Why can’t I upload?",
    "On desktop, open a folder that holds files in a course you’ve taken. Courses added under Others are read-only.",
  ],
  [
    "Where are last year’s papers?",
    "Open a course, choose the year, then look for the exam or previous papers folder.",
  ],
  [
    "Where can I check an upload?",
    "Open Profile and look under Your Contributions for the review status.",
  ],
];

export default function Help() {
  return (
    <div className="main-wrapper">
      <div>
        <NavBar />
        <main className="help-page">
          <header>
            <h1>Help</h1>
            <div className="help-actions">
              <a
                href="https://github.com/Coding-Club-IITG/CourseHub/issues/new"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M9 22v-4c-5 1-5-3-8-3m14 7v-4c0-1-.2-2-1-2.5C20 15 22 12 21 7l-1-2V1l-5 2H9L4 1v4C0 10 3 15 10 15.5c-.8.5-1 1.5-1 2.5" />
                </svg>
                Click here for feature requests or bug reports
              </a>
            </div>
          </header>
          <div className="help-columns">
            <div>
              <section>
                <h2>Common questions</h2>
                {answers.map(([title, answer]) => (
                  <details key={title}>
                    <summary>{title}</summary>
                    <p>{answer}</p>
                  </details>
                ))}
                <a
                  href="https://codingclub.in/blog/meet-coursehub-find-share-and-organise-course-material"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read the Coding Club guide <span aria-hidden="true">↗</span>
                </a>
              </section>
            </div>
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
