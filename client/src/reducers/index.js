import { combineReducers } from "redux";
import FileBrowserReducer from "./file-browser-reducer";
import UserReducer from "./user-reducer";
import url_reducer from "./url-reducer";
const reducers = combineReducers({
  fileBrowser: FileBrowserReducer,
  user: UserReducer,
  URLS: url_reducer,
});

export default function rootReducer(state, action) {
  if (action.type === "LOG_OUT" || action.type === "LOG_IN") state = undefined;
  return reducers(state, action);
}
