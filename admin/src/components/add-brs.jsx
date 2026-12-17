import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useState } from "react";
import { Modal, ModalHeader, ModalBody, ModalCloseButton } from "./ui/modal";
import { uploadBRs, createBR } from "../apis/br";
import { FaUser, FaFileCsv } from "react-icons/fa";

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
  return (
    <Modal
      busy={busy}
      label="Add Branch Representatives"
      isOpen={true}
      onClose={onClose}
    >
      <ModalCloseButton disabled={busy} onClose={onClose} />
      <ModalHeader className="text-xl font-bold text-gray-900 mb-0 pr-5">
        Add Branch Representatives
      </ModalHeader>

      <div className="flex flex-wrap gap-1 mt-4 mb-5 bg-gray-100 p-1 rounded-lg">
        <button
          disabled={busy}
          aria-pressed={tab === "single"}
          onClick={() => {
            setTab("single");
            setFile(null);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-all duration-200 ${
            tab === "single"
              ? "bg-white text-blue-700 shadow-sm border border-gray-200/80"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          <FaUser className="h-3.5 w-3.5" />
          Single BR
        </button>
        <button
          disabled={busy}
          aria-pressed={tab === "bulk"}
          onClick={() => setTab("bulk")}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-all duration-200 ${
            tab === "bulk"
              ? "bg-white text-blue-700 shadow-sm border border-gray-200/80"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          <FaFileCsv className="h-3.5 w-3.5" />
          Bulk Upload
        </button>
      </div>

      <ModalBody>
        {tab === "single" && (
          <div>
            <p className="text-sm text-gray-500 mb-4">
              Add a single user as a Branch Representative using their
              registered email.
            </p>
            <form onSubmit={handleSingleSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="br-email"
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  Email Address
                </label>
                <Input
                  id="br-email"
                  type="email"
                  placeholder="e.g. student@iitg.ac.in"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setSingleError(null);
                    setSingleSuccess(null);
                  }}
                  disabled={singleLoading}
                />
              </div>
              {singleError && (
                <p
                  role="alert"
                  className="text-xs text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-md"
                >
                  {singleError}
                </p>
              )}
              {singleSuccess && (
                <p
                  role="status"
                  className="text-xs text-green-700 bg-green-50 border border-green-100 px-3 py-2 rounded-md"
                >
                  {singleSuccess}
                </p>
              )}
              <Button
                type="submit"
                disabled={singleLoading || !email.trim()}
                className="w-full mt-2"
              >
                {singleLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
                    Adding...
                  </>
                ) : (
                  "Add BR"
                )}
              </Button>
            </form>
          </div>
        )}

        {tab === "bulk" && (
          <div>
            <p className="text-sm text-gray-500 mb-4">
              Upload a CSV file with one column named{" "}
              <code className="bg-gray-100 text-gray-700 px-1 py-0.5 rounded text-xs font-mono">
                email
              </code>{" "}
              to add multiple BRs at once.
            </p>
            <form onSubmit={handleBulkSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="br-file"
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  CSV File
                </label>
                <Input
                  id="br-file"
                  type="file"
                  accept=".csv"
                  onChange={(e) => {
                    setFile(e.target.files[0]);
                    setBulkError(null);
                    setBulkSuccess(null);
                    setBulkWarnings(null);
                  }}
                  disabled={bulkLoading}
                />
                {file && (
                  <p className="text-xs text-gray-500 mt-1">
                    Selected:{" "}
                    <span className="font-medium text-gray-700">
                      {file.name}
                    </span>
                  </p>
                )}
              </div>
              {bulkError && (
                <p
                  role="alert"
                  className="text-xs text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-md"
                >
                  {bulkError}
                </p>
              )}
              {bulkSuccess && (
                <p
                  role="status"
                  className="text-xs text-green-700 bg-green-50 border border-green-100 px-3 py-2 rounded-md"
                >
                  {bulkSuccess}
                </p>
              )}
              {bulkWarnings && (
                <p className="text-xs text-yellow-700 bg-yellow-50 border border-yellow-100 px-3 py-2 rounded-md">
                  <strong>Warning:</strong> {bulkWarnings}
                </p>
              )}
              <Button
                type="submit"
                disabled={bulkLoading || !file}
                className="w-full mt-2"
              >
                {bulkLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
                    Uploading...
                  </>
                ) : (
                  "Upload CSV"
                )}
              </Button>
            </form>
          </div>
        )}
      </ModalBody>
    </Modal>
  );
};

export default AddBRs;
