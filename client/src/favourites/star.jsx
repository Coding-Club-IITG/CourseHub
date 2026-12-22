import { useSelector, useStore } from "react-redux";
import { ItemButton } from "../screens/browse/components/item-name";
import { toast } from "../feedback";
import { setFavourite } from "./state";

export function useFavourite(id) {
  const store = useStore();
  const session = useSelector((s) => s.favourites.session);
  const pending = useSelector((s) => id in s.favourites.pending);
  const saved = useSelector(
    (s) => s.favourites.pending[id] ?? !!s.favourites.saved[id],
  );

  async function change(save, undo = true) {
    try {
      const changed = await setFavourite(store, session, id, save);
      if (!changed || save) return;
      if (!undo) {
        toast.info("Removed from favourites");
        return;
      }
      toast.info(
        <span className="favourite-removed">
          Removed from favourites
          <button type="button" onClick={() => change(true)}>
            Undo
          </button>
        </span>,
      );
    } catch (error) {
      if (store.getState().favourites.session === session)
        toast.error(error.message || "Couldn't update favourites. Try again.");
    }
  }
  return { saved, pending, change, session };
}

export function FavouriteStar({ name, saved, pending, onClick }) {
  return (
    <ItemButton
      className="favourite-star"
      label={"Favourite " + name}
      aria-pressed={saved}
      aria-disabled={pending}
      title={saved ? "Remove from favourites" : "Add to favourites"}
      onClick={pending ? undefined : onClick}
    >
      <span aria-hidden="true" />
    </ItemButton>
  );
}

export function FileStar({ id, name }) {
  const { saved, pending, change, session } = useFavourite(id);
  if (!session) return null;
  return (
    <FavouriteStar
      name={name}
      saved={saved}
      pending={pending}
      onClick={() => change(!saved)}
    />
  );
}
