import { toast } from "../../../../feedback";
import { useSelector, useDispatch } from "react-redux";
import { updateUser } from "../../../../api/user";
import { UpdateUserAction } from "../../../../actions/user-actions";
import { useState } from "react";
import Container from "../../../../components/container";
import formatName from "../../../../utils/format-name";
import formatBranch from "../../../../utils/format-branch";
import SemCard from "./semester-card/index";
import "./styles.scss";

const FrontBanner = ({ sample }) => {
  const dispatch = useDispatch();
  const [isNameEdit, setIsNameEdit] = useState(false);
  const current = useSelector((state) => state.user.user);
  const profile = sample ?? current;

  const [userName, setUserName] = useState("");
  const [saving, setSaving] = useState(false);
  function editNameHandler() {
    setUserName(formatName(profile.name));
    setIsNameEdit(true);
  }
  async function submitNameHandler() {
    if (saving) return;
    toast.dismiss("profile-name");
    const newUserName = userName.trim();
    if (!newUserName) {
      toast.error("Name cannot be empty.", { toastId: "profile-name" });
      return;
    }
    const change = { newUserName };
    setSaving(true);
    try {
      await updateUser(change);
      dispatch(UpdateUserAction(change));
      setIsNameEdit(false);
      toast.success("Name updated.");
    } catch {
      toast.error("Couldn't save your name. Try again.", {
        toastId: "profile-name",
      });
    } finally {
      setSaving(false);
    }
  }
  return (
    <Container color={"dark"}>
      <div className="front_banner">
        <div className="banner_text">
          <div className="texts" data-tour="name">
            <div className="sub_head">
              <span>MY PROFILE</span>
            </div>
            <header>
              {isNameEdit ? (
                <input
                  autoFocus
                  aria-label="Student name"
                  readOnly={saving}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing)
                      submitNameHandler();
                  }}
                  id="nameField"
                  className="inputName"
                  value={userName}
                  onChange={(event) => {
                    setUserName(event.target.value);
                  }}
                  type="text"
                />
              ) : (
                formatName(profile?.name)
              )}
              {isNameEdit ? (
                <button
                  type="button"
                  aria-label={saving ? "Saving name" : "Save name"}
                  disabled={saving}
                  className="tickDiv"
                  onClick={submitNameHandler}
                />
              ) : (
                <button
                  type="button"
                  aria-label="Edit name"
                  className="editDiv"
                  onClick={sample ? undefined : editNameHandler}
                />
              )}
            </header>
            <div className="branch">
              {formatBranch(profile?.degree, profile?.department)}
            </div>
          </div>

          <SemCard sem={profile.semester} />
        </div>
      </div>
    </Container>
  );
};
export default FrontBanner;
