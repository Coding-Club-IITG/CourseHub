const [major, minor] = process.versions.node.split(".").map(Number);
if (major !== 24 || minor < 12) {
  throw new Error(
    `CourseHub requires Node 24.x, found ${process.versions.node}`,
  );
}
