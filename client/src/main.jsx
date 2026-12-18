import ReactDOM from "react-dom/client";
import { purgeLegacyCourses } from "./utils/frontend-cache";
import { watchSession } from "./utils/session";
import App from "./app";

import "./index.css";

import { createStore } from "redux";
import reducers from "./reducers";
purgeLegacyCourses();
const store = createStore(reducers);
watchSession(store);
import { Provider } from "react-redux";
import axios from "axios";
axios.defaults.withCredentials = true;

ReactDOM.createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <App />
  </Provider>,
);
