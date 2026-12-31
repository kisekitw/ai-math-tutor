export function phoneUploadFileError(fileName: string, error: string): string {
  const name = fileName.trim() || "未命名檔案";
  return `${name}：${error}`;
}

export async function sendPhonePhotoBatch(
  files: readonly File[],
  sendOne: (
    file: File,
  ) => Promise<{ ok: true } | { ok: false; error: string }>,
): Promise<{ uploaded: number; errors: string[] }> {
  let uploaded = 0;
  const errors: string[] = [];
  for (const file of files) {
    const result = await sendOne(file);
    if (result.ok) {
      uploaded += 1;
      continue;
    }
    errors.push(phoneUploadFileError(file.name, result.error));
  }
  return { uploaded, errors };
}
