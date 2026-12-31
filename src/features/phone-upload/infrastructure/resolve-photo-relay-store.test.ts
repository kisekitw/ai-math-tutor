import { describe, expect, test } from "vitest";
import {
  PHONE_UPLOAD_UNCONFIGURED_MESSAGE,
  resolvePhotoRelayStore,
} from "./resolve-photo-relay-store";

describe("resolvePhotoRelayStore", () => {
  test("uses the in-memory fake store in tutor test mode", () => {
    const resolved = resolvePhotoRelayStore({ TUTOR_TEST_MODE: "1" });
    expect(resolved.ok).toBe(true);
  });

  test("requires blob credentials outside test mode", () => {
    expect(resolvePhotoRelayStore({})).toEqual({
      ok: false,
      error: PHONE_UPLOAD_UNCONFIGURED_MESSAGE,
    });
    expect(
      resolvePhotoRelayStore({ BLOB_READ_WRITE_TOKEN: "token" }).ok,
    ).toBe(true);
  });
});
