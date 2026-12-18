// Require a database name to avoid writing to MongoDB's default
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
