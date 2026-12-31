import { describe, expect, test } from "vitest";
import { PHONE_UPLOAD_MIME_MESSAGE } from "../domain/upload";
import {
  phoneUploadFileError,
  sendPhonePhotoBatch,
} from "./send-phone-photos";

describe("sendPhonePhotoBatch", () => {
  test("keeps uploading later files after one file fails and names the failed file", async () => {
    const files = [
      new File(["one"], "one.jpg", { type: "image/jpeg" }),
      new File(["notes"], "notes.txt", { type: "text/plain" }),
      new File(["three"], "three.jpg", { type: "image/jpeg" }),
    ];
    const sent: string[] = [];
    const result = await sendPhonePhotoBatch(files, async (file) => {
      if (file.name === "notes.txt") {
        return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE };
      }
      sent.push(file.name);
      return { ok: true };
    });
    expect(sent).toEqual(["one.jpg", "three.jpg"]);
    expect(result).toEqual({
      uploaded: 2,
      errors: [phoneUploadFileError("notes.txt", PHONE_UPLOAD_MIME_MESSAGE)],
    });
  });
});
