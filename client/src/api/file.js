import root from "./server";
import API from "./content-client";

export const verifyFile = async (file) => {
  const { data } = await API.put(`/files/verify/${file._id}`, {
    name: file.name,
  });
  return data;
};

export function thumbnailSource(url) {
  return url?.startsWith("/api/file/thumbnail/") ? root + url : url;
}
const batches = new Map();
export function getThumbnail(id, repair = false) {
  let batch = batches.get(repair);
  if (!batch) {
    const current = (batch = new Map());
    batches.set(repair, current);
    setTimeout(async () => {
      if (batches.get(repair) === current) batches.delete(repair);
      let results;
      try {
        ({ data: results } = await API.post("/file/thumbnails", {
          ids: [...current.keys()],
          repair,
        }));
      } catch {
        results = {};
      }
      for (const [key, resolve] of current)
        for (const done of resolve) done(results?.[key]);
    }, 20);
  }
  return new Promise((resolve) => {
    if (!batch.has(id)) batch.set(id, []);
    batch.get(id).push(resolve);
    if (batch.size === 100) batches.delete(repair);
  });
}

export { fileUrl } from "../../../ui/file-url";

export const renameFile = async (fileId, newName) => {
  const { data } = await API.put(`/files/rename/${fileId}`, { newName });
  return data;
};
