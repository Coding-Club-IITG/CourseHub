import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useState } from "react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "./ui/modal";
import { uploadBRs, createBR } from "../apis/br";
import { ModeSwitch } from "./ui/page";
import { Alert } from "./ui/alert";

const AddBRs = ({ onSuccess, onClose }) => {
  const [tab, setTab] = useState("single");

  const [email, setEmail] = useState("");
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState(null);
  const [singleSuccess, setSingleSuccess] = useState(null);

  const [file, setFile] = useState(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState(null);
  const [bulkSuccess, setBulkSuccess] = useState(null);
  const [bulkWarnings, setBulkWarnings] = useState(null);

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    setSingleError(null);
    setSingleSuccess(null);
    if (!email.trim()) {
      setSingleError("Please enter an email address.");
      return;
    }
    if (!email.includes("@")) {
      setSingleError("Please enter a valid email address.");
      return;
    }
    setSingleLoading(true);
    try {
      await createBR(email.trim());
      setSingleSuccess(`Successfully added ${email.trim()} as a BR.`);
      setEmail("");
      if (onSuccess) onSuccess();
    } catch (err) {
      setSingleError(err.message || "Failed to add BR.");
    } finally {
      setSingleLoading(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setBulkError(null);
    setBulkSuccess(null);
    setBulkWarnings(null);
    if (!file) {
      setBulkError("Please select a CSV file.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setBulkError("Please upload a CSV file.");
      return;
    }
    setBulkLoading(true);
    try {
      const response = await uploadBRs(file);
      setBulkSuccess(response.message);
      setFile(null);
      e.target.reset();
      if (onSuccess) onSuccess();
    } catch (err) {
      if (err.existingEmails || err.notInUsers) {
        let warning = "";
        if (err.existingEmails?.length > 0)
          warning += `Already existing BRs: ${err.existingEmails.join(", ")}. `;
        if (err.notInUsers?.length > 0)
          warning += `Not found in users: ${err.notInUsers.join(", ")}.`;
        setBulkWarnings(warning);
        setBulkSuccess("Partial upload completed.");
        if (onSuccess) onSuccess();
      } else {
        setBulkError(
          err.error || err.message || "An error occurred during upload.",
        );
      }
    } finally {
      setBulkLoading(false);
    }
  };

  const busy = singleLoading || bulkLoading;
  const single = tab === "single";
  const error = single ? singleError : bulkError;
  const success = single ? singleSuccess : bulkSuccess;
  return (
    <Modal busy={busy} label="Add branch representatives" onClose={onClose}>
      <ModalHeader>Add branch representatives</ModalHeader>
      <ModalBody className="space-y-4">
        <ModeSwitch
          options={[
            ["single", "One email"],
            ["bulk", "CSV upload"],
          ]}
          value={tab}
          disabled={busy}
          onChange={(value) => {
            if (value === tab) return;
            setTab(value);
            setFile(null);
            setBulkWarnings(null);
            setBulkError(null);
            setBulkSuccess(null);
            setSingleSuccess(null);
            setSingleError(null);
          }}
        />
        <form
          id="br-form"
          className="space-y-4 [&_label]:block [&_label]:font-semibold [&_label]:text-foreground [&_label]:mb-1"
          onSubmit={single ? handleSingleSubmit : handleBulkSubmit}
        >
          {single ? (
            <>
              <p id="br-help">
                Register a BR by email. Their current courses determine which
                courses they cover.
              </p>
              <label htmlFor="br-email">Institute email</label>
              <Input
                key="email"
                id="br-email"
                type="email"
                aria-describedby="br-help"
                required
                placeholder="student@iitg.ac.in"
                value={email}
                disabled={busy}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSingleError(null);
                  setSingleSuccess(null);
                }}
              />
            </>
          ) : (
            <>
              <p id="br-help">
                Use one column headed <strong>email</strong> and one address per
                row.
              </p>
              <label htmlFor="br-file">BR list</label>
              <Input
                key="csv"
                type="file"
                id="br-file"
                accept=".csv"
                required
                aria-describedby="br-help"
                disabled={busy}
                onChange={(e) => {
                  setFile(e.target.files[0]);
                  setBulkError(null);
                  setBulkSuccess(null);
                  setBulkWarnings(null);
                }}
              />
            </>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          {success && (
            <Alert role="status" variant="success">
              {success}
            </Alert>
          )}
          {bulkWarnings && <Alert variant="warning">{bulkWarnings}</Alert>}
        </form>
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="br-form"
          disabled={busy || (single ? !email.trim() : !file)}
        >
          {busy ? "Saving…" : single ? "Add BR" : "Upload CSV"}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AddBRs;
