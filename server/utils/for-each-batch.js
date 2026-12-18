// Avoid scheduling every row of an uploaded file at once.
export async function forEachBatch(rows, apply, limit = 4) {
  let offset = 0;
  async function worker() {
    while (offset < rows.length) {
      await apply(rows[offset++]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(rows.length, limit) }, worker),
  );
}
