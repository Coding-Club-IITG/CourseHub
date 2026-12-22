export function steps(
  page,
  {
    mobile,
    empty,
    previous,
    exams,
    readOnly,
    br,
    brSection,
    rejected,
    noYears,
  },
) {
  if (brSection) {
    if (page === "profile")
      return [
        {
          target: "contribution",
          title: "Review a contribution",
          text: "Select the file name to check its contents and make sure it belongs in this course.",
          sample: empty && "Sample submission",
        },
        {
          target: "review",
          title: "Approve or reject",
          text: "Approve publishes the file. For a pending file, Delete opens a rejection dialog where you can leave feedback.",
          sample: empty && "Sample submission",
        },
      ];
    if (page === "browse")
      return [
        {
          target: "new-year",
          title: "Organise a new year",
          text: "New Year adds a year to this course. Check for an existing year first.",
        },
        {
          target: "add-folder",
          title: "Add a folder",
          text: "Choose whether the new folder will hold files or more folders.",
          sample: noYears && "Sample year",
        },
      ];
    return [
      {
        target: "contribute",
        title: "Publish a file",
        text: "As a BR, you can publish directly with Add File. Check the course and folder before uploading.",
      },
      {
        target: "pending",
        title: "Check pending files",
        text: "Review the file before approving it. You can also review contributions in Profile.",
        sample:
          !document.querySelector('[data-tour="pending"]') && "Sample file",
      },
    ];
  }
  if (page === "profile") {
    const name = {
      target: "name",
      title: "Your profile",
      text: "Use the pencil to change the name shown on your profile.",
    };
    if (br) return [name];
    return [
      name,
      {
        target: "contribution",
        title: "Your contributions",
        text: "Pending files are waiting for review. Verified files are available to other students.",
        sample: empty && "Sample submission",
      },
      {
        target: "rejected",
        title: "Try again",
        text: mobile
          ? "Check the feedback on rejected files. Open Profile on desktop to retry an upload."
          : "Check the feedback on rejected files. When available, Retry takes you to the original folder.",
        sample: !rejected && "Sample feedback",
      },
    ];
  }
  if (page === "browse" || page === "files") {
    const share = {
      target: mobile ? "menu" : "share",
      title: "Share this location",
      text: mobile
        ? "Choose Share from the menu to copy a link. Anyone opening it needs to sign in."
        : "Share a link to this folder or the whole course. Anyone opening it needs to sign in.",
    };
    const items =
      page === "browse"
        ? [
            {
              target: "years",
              title: "Switch years",
              sample: noYears && "Sample year",
              text: mobile
                ? "Use the course and year menus to find older papers."
                : "The newest year opens first. Choose an earlier year for older papers.",
            },
            {
              target: "folder",
              sample: empty && "Sample folder",
              title: "Open a folder",
              text: "The count includes files in subfolders.",
            },
            share,
          ]
        : [
            {
              target: "file",
              sample:
                !document.querySelector('[data-tour="file"]') && "Sample file",
              title: "Preview or download",
              text: "View opens a new tab. Use the arrow to download. Star an approved file to find it on your dashboard.",
            },
            ...(!mobile
              ? [
                  {
                    target: "zip",
                    title: "Download a folder",
                    text: "Save this folder as a ZIP file. For large folders, download smaller parts.",
                  },
                ]
              : []),
            share,
            ...(!br && !mobile && !readOnly
              ? [
                  {
                    target: "contribute",
                    title: "Share your notes",
                    text: "Open Contribute to send files for review. Check Profile for updates.",
                  },
                ]
              : []),
          ];
    if (page === "files" && (readOnly || mobile))
      items[0].text += readOnly
        ? " Shortcuts under Others are read-only."
        : " Uploads are available on desktop.";
    return items;
  }
  if (page === "dashboard")
    return [
      {
        target: "courses",
        title: "Your courses",
        text: "This semester's courses appear here automatically. Files you star appear under Favourites below your courses.",
        sample: empty && "Sample course",
      },
      {
        target: "search",
        title: "Find a course",
        text: "Search by code or name. If a course is missing, search the full catalogue.",
      },
      {
        target: "add",
        title: "Add a shortcut",
        text: "Add Course saves a read-only shortcut under Others. It won't change your registration.",
      },
      {
        target: "previous",
        title: "Previous courses",
        text: "Try Show Previous Courses to find materials from an earlier semester.",
        safe: true,
        sample: !previous && "Sample semester",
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
