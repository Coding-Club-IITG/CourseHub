const phone = window.matchMedia("(max-width: 768px)");

export const subscribeToWidth = (onChange) => {
  phone.addEventListener("change", onChange);
  return () => phone.removeEventListener("change", onChange);
};

export const isPhone = () => phone.matches;

export const notificationProps = (mobile) => ({
  className: "ch-notices",
  position: mobile ? "bottom-center" : "top-right",
  limit: mobile ? 1 : 2,
  pauseOnHover: true,
  pauseOnFocusLoss: true,
  closeOnClick: true,
  draggable: false,
  role: "status",
});

// Each app supplies its own installed Toastify instance.
export function createFeedback(toast) {
  const notify = (type, autoClose) => (message, options) =>
    toast[type](message, {
      autoClose,
      role: type === "error" ? "alert" : "status",
      ...options,
    });

  return {
    success: notify("success", 3500),
    info: notify("info", 5000),
    warning: notify("warning", 7000),
    error: notify("error", false),
    dismiss: toast.dismiss,
  };
}
