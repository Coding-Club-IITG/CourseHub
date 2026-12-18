export const canViewFile = (file, isBR) => !!(isBR || file?.isVerified);
export const getSubtreeFileCount = (folder, isBR) => {
  if (!folder || typeof folder !== "object") return 0;

  if (folder.hasMore) return null;

  if (folder.childType === "File") {
    return Array.isArray(folder.children)
      ? folder.children.reduce(
          (count, file) => count + Number(canViewFile(file, isBR)),
          0,
        )
      : 0;
  }

  // Recount loaded folders so local edits show up immediately
  if (folder.childType === "Folder" && Array.isArray(folder.children)) {
    let total = 0;
    for (const child of folder.children) {
      const count = getSubtreeFileCount(child, isBR);
      if (count === null) return null;
      total += count;
    }
    return total;
  }

  // Stored totals can include pending files, so only BRs use them
  if (isBR && typeof folder.totalFileCount === "number") {
    return folder.totalFileCount;
  }

  return 0;
};

export const findFolderById = (folders, id) => {
  if (!folders || !Array.isArray(folders) || !id) return null;
  for (const folder of folders) {
    if (folder?._id === id) return folder;
    if (folder?.children?.length) {
      const result = findFolderById(folder.children, id);
      if (result) return result;
    }
  }
  return null;
};

export const findYearIndexForFolder = (years, targetFolderId) => {
  if (!Array.isArray(years) || !targetFolderId) return -1;
  return years.findIndex(
    (y) =>
      y?._id === targetFolderId || findFolderById(y?.children, targetFolderId),
  );
};

export const findParentFolder = (folders, targetId) => {
  if (!folders || !Array.isArray(folders) || !targetId) return null;

  for (const folder of folders) {
    if (folder?.children?.some((child) => child?._id === targetId)) {
      return folder;
    }
    if (folder?.children?.length) {
      const found = findParentFolder(folder.children, targetId);
      if (found) return found;
    }
  }
  return null;
};
