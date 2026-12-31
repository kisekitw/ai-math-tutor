# Import a problem from a phone

A student on a computer opens a QR session, a phone uploads one or more problem photos, and the computer enters the existing crop flow.

## Sub-features

- `phone-qr` shows a QR code, a 6-character short code, and a 10-minute lifetime.
- `phone-upload` lets the phone open the camera or pick from the album, then shows `已傳到電腦 ✓`.
- `phone-receive` polls until photos appear on the computer and the student picks one to crop.
- `phone-errors` shows Traditional Chinese messages for a wrong short code, a non-image, a file over 10MB, or an expired session.

## How to get to it (user POV)

- Open `/` on a computer.
- Choose `用手機拍照`.
- Scan the QR code, or open `/phone-upload` and enter the short code.
- Send a photo from the phone.
- On the computer, choose a received photo.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`, which selects the in-memory fake relay store.
- Use two browser contexts: desktop 1280×800 and phone 390×844 with touch.

- **Open QR.** Choose `用手機拍照`. `phone-upload-qr` and a 6-character `phone-upload-short-code` are visible.
- **Upload from phone.** Open the QR `data-upload-url` on the phone. Set `e2e/fixtures/elementary-worksheet.jpg` on `phone-photo-input`. Choose `傳到電腦`. Confirm `已傳到電腦 ✓`.
- **Receive on desktop.** Within a few seconds `phone-received-photo-1` appears. A second upload shows `phone-received-photo-2`.
- **Crop.** Choose a received photo. Heading `框選這一題` appears.
- **Expire.** `POST /api/phone-upload/test/expire` with the session token, reopen the phone upload path, and confirm the expired Traditional Chinese message. Choose `重新產生 QR` and confirm a new short code.

## Gotchas

- Automated tests must keep `TUTOR_TEST_MODE=1`. Do not point this path at the real Blob store.
- The phone compresses photos to a JPEG with long side at most 2048px before upload. Originals over 10MB still show `圖片不可超過 10MB`.
- The computer poll returns photo ids. The computer then fetches each photo as a data URL. Private blob URLs stay on the server.
- Session QR lifetime is 10 minutes. Cloud photo copies expire after 1 hour. Blob `ttlDays` cannot express 1 hour, so the app deletes photos on dialog close and cleans photos older than 1 hour when a new session starts. Polls expire photos for the current session only. Blob `ttlDays: 1` is only a day-granularity backup.
