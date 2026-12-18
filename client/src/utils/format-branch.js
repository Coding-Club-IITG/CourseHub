const labels = {
  btech: "B.Tech.",
  mtech: "M.Tech.",
  bdes: "B.Des.",
  mdes: "M.Des.",
  bs: "BS",
  phd: "Ph.D.",
  msc: "M.Sc.",
  ma: "MA",
  mba: "MBA",
};
export default function formatBranch(degree, branch) {
  const name = degree?.trim() || "";
  return (
    [labels[name.toLowerCase().replace(/[.\s-]/g, "")] || name, branch]
      .filter((v) => v && v !== "Unknown")
      .join(" in ") || "Unknown"
  );
}
