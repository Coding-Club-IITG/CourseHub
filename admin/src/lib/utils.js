import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function count(n, label) {
  return `${n} ${label}${n === 1 ? "" : "s"}`;
}
