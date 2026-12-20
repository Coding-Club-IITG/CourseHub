import BR from "./br.model.js";

export const emailCollation = { locale: "en", strength: 2 };
export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export async function registeredBR(email) {
  const key = normalizeEmail(email);
  return !!key && !!(await BR.exists({ email: key }).collation(emailCollation));
}

export function revokeBR(email, session) {
  const key = normalizeEmail(email);
  if (!key) throw new Error("Student email missing");
  return BR.deleteMany({ email: key }, { session }).collation(emailCollation);
}

export async function enroll(email, session) {
  let record;
  try {
    record = await BR.findOneAndUpdate(
      { email },
      { $setOnInsert: { email } },
      {
        session,
        upsert: true,
        returnDocument: "after",
        includeResultMetadata: true,
        collation: emailCollation,
      },
    );
  } catch (error) {
    if (!session && error.code === 11000) return null;
    throw error;
  }
  if (!record.lastErrorObject.upserted) return null;

  return record.value;
}
