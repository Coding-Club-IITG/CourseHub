import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app";

import "./index.css";

import "./fonts/proxima-nova-thin.otf";
import "./fonts/proxima-nova-regular.otf";
import "./fonts/proxima-nova-black.otf";
import "./fonts/proxima-nova-bold.otf";

import { createStore } from "redux";
import reducers from "./reducers";
const store = createStore(reducers);
import { Provider } from "react-redux";
import axios from "axios";
axios.defaults.withCredentials = true;

ReactDOM.createRoot(document.getElementById("root")).render(
	<Provider store={store}>
		<App />
	</Provider>
);
