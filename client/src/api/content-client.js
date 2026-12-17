import axios from "axios";
import serverRoot from "./server";

const API = axios.create({
  baseURL: `${serverRoot}/api`,
  withCredentials: true,
});

API.interceptors.request.use((req) => {
  let token;
  try {
    token = JSON.parse(localStorage.getItem("profile"))?.token;
  } catch {
    // Use the existing cookie session if the optional profile is unavailable.
  }
  if (token) req.headers.Authorization = `Bearer ${token}`;
  return req;
});

export default API;
