import axios from "axios";
axios.defaults.withCredentials = true;
import root from "./server";

export const CreateNewContribution = (data, signal) =>
  axios.post(`${root}/api/contribution/`, data, { signal });

export function uploadContributionFile({
  contributionId,
  file,
  name,
  operationId,
  signal,
  onUploadProgress,
}) {
  const body = new FormData();
  body.append("operationId", operationId);
  body.append("file", file, name);
  return axios.post(`${root}/api/contribution/upload`, body, {
    headers: { "contribution-id": contributionId },
    withCredentials: true,
    signal,
    onUploadProgress,
  });
}

export const GetMyContributions = async (before) => {
  const resp = await axios.get(`${root}/api/contribution/`, {
    params: { before },
  });
  return resp;
};

export const GetBrContribution = async (before) => {
  const resp = await axios.post(
    `${root}/api/contribution/br` +
      (before ? "?before=" + encodeURIComponent(before) : ""),
  );
  return resp;
};

const feedbackUrl = root + "/api/contribution/rejections";
export const getRejections = () => axios.get(feedbackUrl);
export const clearRejection = (id) =>
  axios.delete(feedbackUrl + "/" + encodeURIComponent(id));
