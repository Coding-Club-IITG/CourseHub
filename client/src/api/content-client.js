import axios from "axios";
import serverRoot from "./server";

const API = axios.create({
  baseURL: `${serverRoot}/api`,
  withCredentials: true,
});

export default API;
