export const formatFileSize = (file_size) => {
  try {
    file_size = file_size / (1024 * 1024);
    return parseFloat(file_size) > 1
      ? parseFloat(file_size).toFixed(0) + "MB"
      : (parseFloat(file_size) * 1000).toFixed(0) + "KB";
  } catch {
    return "invalid";
  }
};
export const formatFileType = (name) => {
  try {
    return name.slice(name.length - 4).split(".")[0]
      ? name.slice(name.length - 4).split(".")[0]
      : name.slice(name.length - 4).split(".")[1];
  } catch {
    return "invalid";
  }
};
export const formatFileName = (name) => {
  try {
    return name.length > 20 ? name.slice(0, 20) + "..." : name;
  } catch {
    return "invalid";
  }
};

export const splitFilename = (name) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

export const filenameKey = (name) => name.trim().normalize("NFC").toLowerCase();

// Stored names include the uploader between the last tilde and the extension.
export const visibleFilename = (name) => {
  const tilde = name.lastIndexOf("~");
  if (tilde < 0) return name;
  const dot = name.lastIndexOf(".");
  return name.slice(0, tilde) + (dot > tilde ? name.slice(dot) : "");
};
