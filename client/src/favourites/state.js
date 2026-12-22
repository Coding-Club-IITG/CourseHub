import { privateApi } from "../../../ui/private-api";
import server from "../api/server";

const empty = { ids: [], saved: {}, pending: {}, revision: 0 };

function valid(ids, revision) {
  return Array.isArray(ids) && Number.isInteger(revision);
}

function snapshot({ ids, revision }) {
  return {
    ids,
    revision,
    saved: Object.fromEntries(ids.map((id) => [id, true])),
  };
}

export default function favourites(state = empty, action) {
  if (action.type === "LOG_IN") {
    const { user, ids, revision } = action.payload;
    if (!valid(ids, revision)) return empty;
    return {
      ...empty,
      ...snapshot({ ids, revision }),
      session: user.sessionTag,
    };
  }
  if (!state.session || state.session !== action.session) return state;
  const { id, result } = action;
  switch (action.type) {
    case "FAVOURITE_PENDING":
      return { ...state, pending: { ...state.pending, [id]: action.save } };
    case "FAVOURITES_RECEIVED": {
      const pending = { ...state.pending };
      if (id) delete pending[id];
      // A later change to another file may have finished first
      if (!result || result.revision < state.revision)
        return { ...state, pending };
      return { ...state, ...snapshot(result), pending };
    }
    default:
      return state;
  }
}

function api(store) {
  return privateApi(
    server + "/api/user/favourites",
    store.getState().user.user._id,
  );
}

async function list(store) {
  const { items, revision } = await api(store)("");
  if (!valid(items, revision)) throw new Error("Couldn't load favourites.");
  return { items, revision, ids: items.map((item) => item.id).reverse() };
}

export async function loadFavourites(store, session) {
  const result = await list(store);
  store.dispatch({ type: "FAVOURITES_RECEIVED", session, result });
  return result;
}

export async function setFavourite(store, session, id, save) {
  const state = store.getState().favourites;
  if (
    !session ||
    state.session !== session ||
    id in state.pending ||
    !!state.saved[id] === save
  )
    return false;
  store.dispatch({ type: "FAVOURITE_PENDING", session, id, save });
  let result;
  try {
    const request = api(store);
    const response = await (save
      ? request("", { id })
      : request("/" + id, undefined, "DELETE"));
    if (!valid(response.ids, response.revision))
      throw new Error("Couldn't update favourites. Try again.");
    result = response;
  } catch (error) {
    // A lost response can still mean the write committed
    if (
      (!error.status || error.status >= 500) &&
      store.getState().favourites.session === session
    )
      result = await list(store).catch(() => null);
    if (!result || result.ids.includes(id) !== save) throw error;
  } finally {
    store.dispatch({ type: "FAVOURITES_RECEIVED", session, id, result });
  }
  return store.getState().favourites.session === session;
}
