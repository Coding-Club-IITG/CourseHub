import { combineReducers } from "redux";
import FileBrowserReducer from "./file-browser-reducer";
import UserReducer from "./user-reducer";
import url_reducer from "./url-reducer";
const reducers = combineReducers({
    fileBrowser: FileBrowserReducer,
    user: UserReducer,
    URLS: url_reducer,
});

export default reducers;
