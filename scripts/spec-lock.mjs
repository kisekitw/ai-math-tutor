export function parseDiffNameOnly(diffOutput) {
  return diffOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function changedFeatureFiles(changedPaths) {
  return changedPaths
    .map((filePath) => filePath.replaceAll("\\", "/"))
    .filter(
      (filePath) =>
        filePath.startsWith("features/") && filePath.endsWith(".feature"),
    );
}

export function checkSpecLock(changedPaths) {
  const files = changedFeatureFiles(changedPaths);
  return {
    ok: files.length === 0,
    changedFeatureFiles: files,
  };
}
