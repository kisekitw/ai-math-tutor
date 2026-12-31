import { describe, expect, test } from "vitest";
import {
  PHONE_UPLOAD_MIME_MESSAGE,
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
} from "../domain/upload";
import { preparePhonePhoto } from "./prepare-phone-photo";

describe("preparePhonePhoto", () => {
  test("rejects originals over 10MB before compression", async () => {
    const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "huge.jpg", {
      type: "image/jpeg",
    });
    await expect(preparePhonePhoto(file)).resolves.toEqual({
      ok: false,
      error: PHONE_UPLOAD_TOO_LARGE_MESSAGE,
    });
  });

  test("rejects non-image files", async () => {
    const file = new File(["not-an-image"], "notes.txt", {
      type: "text/plain",
    });
    await expect(preparePhonePhoto(file)).resolves.toEqual({
      ok: false,
      error: PHONE_UPLOAD_MIME_MESSAGE,
    });
  });
});
