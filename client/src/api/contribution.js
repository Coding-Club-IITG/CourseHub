import axios from "axios";
axios.defaults.withCredentials = true;
import root from "./server";

export const CreateNewContribution = async (data) => {
  const resp = await axios.post(`${root}/api/contribution/`, data);
  return resp;
};
export const GetMyContributions = async () => {
  const resp = await axios.get(`${root}/api/contribution/`);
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
