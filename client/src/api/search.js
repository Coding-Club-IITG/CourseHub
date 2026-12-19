import axios from "axios";
import serverRoot from "./server";

export const GetSearchResult = async (wordArr, page = 1) => {
  const fetched = await axios.post(`${serverRoot}/api/search`, {
    words: wordArr,
    page,
  });
  return fetched;
};
