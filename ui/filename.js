export const splitFilename = (name) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

export function fileDetails({ name, contributor }) {
  const [stem, extension] = splitFilename(name);
  return { stem, extension, contributor };
}
