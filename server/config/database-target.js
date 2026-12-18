// All operations require the application's configured database. Never
// substitute a different host, an implicit database or a second variable.
export function databaseTarget(env = process.env) {
  const { MONGO_URI: uri, MONGODB_URI: alternate } = env;
  if (
    !uri ||
    (alternate && alternate !== uri) ||
    !/^mongodb(?:\+srv)?:\/\/[^/?#\s]+\/[^/?#\s]+(?:\?[^\s#]*)?$/.test(uri)
  ) {
    throw new Error("Set a single MONGO_URI with an explicit database name.");
  }
  return uri;
}
