import PageContent from "../../components/page-content";
import PageHeader from "../../components/page-header";
import Container from "../../components/container";
import Tours from "./tours";
import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { Conversation } from "../../../../ui/help";
import { privateApi } from "../../../../ui/private-api";
import server from "../../api/server";
import { Requests, RequestForm } from "./requests";
import Action from "./action";
import NavBar from "../../components/nav-bar";
import Footer from "../../components/footer";
import "./styles.scss";

const answers = (isBR) => [
  [
    "Why is my course missing?",
    "Check Previous Courses first. For a course outside your registration, use Add Course under Others.",
  ],
  [
    "Why can't I upload?",
    "On desktop, open a folder that holds files in a course you've taken. Courses added under Others are read-only.",
  ],
  [
    "Where are last year's papers?",
    "Open a course, choose the year, then look for the exam or previous papers folder.",
  ],
  [
    "Where can I check an upload?",
    isBR
      ? "Your uploads appear in the folder immediately. To review student uploads, open Pending Contributions in Profile."
      : "Open Profile and look under Your Contributions for the review status.",
  ],
];

export default function Help() {
  const { key, state } = useLocation();
  const user = useSelector((s) => s.user.user);
  return (
    <HelpPage
      key={key + user.sessionTag}
      account={user._id}
      isBR={user.isBR}
      initial={state?.request}
    />
  );
}
function HelpPage({ account, isBR, initial }) {
  const api = useMemo(
    () => privateApi(server + "/api/help", account),
    [account],
  );
  const [{ current, enter }, setView] = useState({
    current: initial,
    enter: initial ? "forward" : "page",
  });
  function open(id) {
    setView({ current: id, enter: id ? "forward" : "back" });
    window.scrollTo(0, 0);
  }

  return (
    <div className="main-wrapper">
      <div>
        <NavBar />
        <PageContent
          className="help-page"
          key={current || "help"}
          enter={enter}
        >
          {current ? (
            <div className="help-detail">
              <Action icon="back" secondary onClick={() => open(null)}>
                Back to Help
              </Action>
              {current === "new" ? (
                <RequestForm api={api} open={open} />
              ) : (
                <Conversation
                  api={api}
                  id={current}
                  Action={Action}
                  onNew={() => open("new")}
                />
              )}
            </div>
          ) : (
            <>
              <PageHeader
                className="help-header"
                aside={
                  <div className="help-actions">
                    <Action icon="message" onClick={() => open("new")}>
                      Ask for help
                    </Action>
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
                      Report a bug or request a feature
                    </a>
                  </div>
                }
              >
                <h1 className="page-label">Help</h1>
              </PageHeader>
              <Container color="light">
                <div className="help-columns">
                  <Tours />
                  <div>
                    <section>
                      <h2>Common questions</h2>
                      {answers(isBR).map(([title, answer]) => (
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
                        Read the full guide <span aria-hidden="true">↗</span>
                      </a>
                    </section>
                    <Requests api={api} open={open} />
                  </div>
                </div>
              </Container>
            </>
          )}
        </PageContent>
      </div>
      <Footer />
    </div>
  );
}
