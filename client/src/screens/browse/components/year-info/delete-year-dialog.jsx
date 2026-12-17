import cross from "../../../../assets/icons/remove-red.svg";

const styles = {
  dialog: {
    backgroundColor: "#fff",
    padding: "25px 30px",
    borderRadius: "8px",
    maxWidth: "400px",
    width: "90%",
    maxHeight: "90dvh",
    overflowY: "auto",
    overflowWrap: "anywhere",
    boxShadow: "0 4px 20px rgba(0, 0, 0, 0.2)",
    textAlign: "center",
    fontFamily: "sans-serif",
  },

  iconImage: {
    width: "80px",
    height: "80px",
    margin: "1em",
  },
  heading: {
    fontSize: "2em",
    color: "black",
  },
  message: {
    fontSize: "1em",
    color: "#374151",
    margin: "1em",
  },
  buttonGroup: {
    display: "flex",
    justifyContent: "center",
    gap: "1em",
  },
  deleteBtn: {
    display: "flex",
    alignItems: "center",
    backgroundColor: "#ef4444",
    color: "#fff",
    border: "none",
    padding: "10px 18px",
    borderRadius: "5px",
    cursor: "pointer",
    fontWeight: "bold",
    fontSize: "1em",
  },
  cancelBtn: {
    backgroundColor: "#9ca3af",
    color: "#fff",
    border: "none",
    padding: "10px 18px",
    borderRadius: "5px",
    cursor: "pointer",
    fontWeight: "bold",
    fontSize: "1em",
  },
};

const ConfirmDelDialog = ({
  year,
  courseCode,
  onConfirm,
  onCancel,
  isLoading = false,
}) => {
  if (!year) return null;

  return (
    <div
      className="confirm-dialog-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-year-title"
        aria-describedby="delete-year-description"
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
        style={styles.dialog}
        className="confirm-modal-box"
      >
        <img src={cross} alt="" style={styles.iconImage} />
        <h3 id="delete-year-title" style={styles.heading}>
          Remove {year.name} from {courseCode}?
        </h3>
        <p id="delete-year-description" style={styles.message}>
          {year.courses?.length > 1
            ? "This year will remain available in the other courses that share it."
            : "All files and folders in this year will be permanently deleted."}{" "}
          This cannot be undone.
        </p>
        <div style={styles.buttonGroup}>
          <button
            autoFocus
            style={styles.cancelBtn}
            onClick={onCancel}
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            style={{
              ...styles.deleteBtn,
              opacity: isLoading ? 0.6 : 1,
              cursor: isLoading ? "not-allowed" : "pointer",
            }}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};

export { ConfirmDelDialog };
