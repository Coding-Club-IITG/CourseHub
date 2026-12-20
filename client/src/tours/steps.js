export function steps(page, { mobile, empty, previous, exams }) {
  if (page === "dashboard")
    return [
      {
        target: "courses",
        title: "Your courses",
        text: "Courses from this semester appear here automatically.",
        sample: empty,
      },
      {
        target: "search",
        title: "Find a course",
        text: "Search by code or name. If a course is missing, search the full catalogue.",
      },
      {
        target: "add",
        title: "Add a shortcut",
        text: "Add Course saves a read-only shortcut under Others. It won’t change your registration.",
      },
      {
        target: "previous",
        title: "Previous courses",
        text: "Try Show Previous Courses to find materials from an earlier semester.",
        safe: true,
        sample: !previous,
      },
      ...(exams
        ? [
            {
              target: "exams",
              title: "Check your exams",
              text: "Open Exams to see dates, times and slots for your courses.",
              safe: true,
            },
          ]
        : []),
      {
        target: "bell",
        title: "Your notifications",
        text: "Open the bell for replies, upload decisions and announcements.",
      },
      {
        target: mobile ? "menu" : "help",
        title: "Find help",
        text: mobile
          ? "Open this menu and choose Help to replay a tour, find answers or contact an admin."
          : "Replay a tour, find answers or ask an admin for help.",
      },
    ];
}
