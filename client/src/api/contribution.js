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

export const getRejections = () =>
  axios.get(root + "/api/contribution/rejections");
