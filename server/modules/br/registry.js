import BR from "./br.model.js";

export const emailCollation = { locale: "en", strength: 2 };
export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export async function registeredBR(email) {
  const key = normalizeEmail(email);
  return !!key && !!(await BR.exists({ email: key }).collation(emailCollation));
}

export function revokeBR(email) {
  const key = normalizeEmail(email);
  if (!key) throw new Error("Student email missing");
  return BR.deleteMany({ email: key }).collation(emailCollation);
}
