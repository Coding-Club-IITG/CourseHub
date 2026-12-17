import { toast as toastify } from "react-toastify";
import { createFeedback } from "../../ui/feedback";
export const toast = createFeedback(toastify);
