import { combineReducers } from "redux";
import FileBrowserReducer from "./file-browser-reducer";
import UserReducer from "./user-reducer";
import favourites from "../favourites/state";
const reducers = combineReducers({
  fileBrowser: FileBrowserReducer,
  user: UserReducer,
  favourites,
});

export default function rootReducer(state, action) {
  if (action.type === "LOG_OUT" || action.type === "LOG_IN") state = undefined;
  return reducers(state, action);
}
