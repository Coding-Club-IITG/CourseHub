import { ActionDialog } from "../../../../components/ui/dialog";

export function AddFolderDialog({
  inputValue,
  onInputChange,
  childType,
  onChildTypeChange,
  ...props
}) {
  return (
    <ActionDialog
      {...props}
      title="Add folder"
      confirm="Create folder"
      pending="Creating…"
      disabled={!inputValue.trim() || !childType}
    >
      <label htmlFor="new-folder-name">Folder name</label>
      <input
        id="new-folder-name"
        placeholder="Name of folder"
        value={inputValue}
        disabled={props.busy}
        onChange={(event) => onInputChange(event.target.value)}
      />
      <label htmlFor="new-folder-type">What will it contain?</label>
      <select
        id="new-folder-type"
        value={childType}
        disabled={props.busy}
        onChange={(event) => onChildTypeChange(event.target.value)}
      >
        <option value="File">Files</option>
        <option value="Folder">Folders</option>
      </select>
    </ActionDialog>
  );
}
