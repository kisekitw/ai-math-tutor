# Import a problem from a phone

A student on a computer opens a QR session, a phone uploads one or more problem photos, and the computer fetches them only when the student presses refresh.

## Sub-features

- `phone-qr` shows a QR code, a 6-character short code, a 10-minute upload lifetime, and `🔄 重新整理`.
- `phone-upload` lets the phone open the camera for one photo or pick multiple album photos, then shows `已傳到電腦 ✓，請回電腦按 🔄 重新整理`.
- `phone-receive` never polls. Pressing `🔄 重新整理` fetches photos uploaded so far and shows them as thumbnails. The button stays disabled for 2 seconds after a press.
- `phone-close-resume` asks before closing or reopening when unfetched photos remain, and remembers the open session in browser storage.
- `phone-errors` shows Traditional Chinese messages for a wrong short code, a non-image, a file over 10MB, an expired upload window, or a closed session.

## How to get to it (user POV)

- Open `/` on a computer.
- Choose `用手機拍照`.
- Scan the QR code, or open `/phone-upload` and enter the short code.
- Send photos from the phone.
- On the computer, press `🔄 重新整理`, then choose a received photo.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`, which selects the in-memory fake relay store.
- Use two browser contexts: desktop 1280×800 and phone 390×844 with touch.

- **Open QR.** Choose `用手機拍照`. `phone-upload-qr`, a 6-character `phone-upload-short-code`, and `🔄 重新整理` are visible.
- **Empty refresh.** Press `🔄 重新整理` before any upload. Confirm `還沒收到照片，傳好後再按一次`.
- **Upload from phone.** Open the QR `data-upload-url` on the phone. Set one photo on `phone-camera-input`, or several on `phone-album-input`. Choose `傳到電腦`. Confirm `已傳到電腦 ✓，請回電腦按 🔄 重新整理`.
- **Receive on desktop.** Confirm the computer still has no thumbnail. Press `🔄 重新整理`. `phone-received-photo-1` and later photos appear in send order.
- **Choose.** After refresh, `自己框題` and `全部自動拆成單題` appear.
- **Crop.** Choose a received photo or `自己框題`. Heading `框選這一題` appears. Other photos in the batch stay available.
- **Close prompt.** Upload without refreshing, choose `關閉`, and confirm `還有 N 張照片沒收，要先收嗎？` with `收下來` and `不用，關閉`.
- **Resume.** Upload without refreshing, reload `/` without `關閉`, choose `用手機拍照`, and confirm `上次還有 N 張照片沒收` with `收下來` and `不要，開新的 QR`.
- **Expire.** Upload a photo, `POST /api/phone-upload/test/expire` with the session token, reopen the phone upload path, and confirm the expired Traditional Chinese message. Press `🔄 重新整理` on the computer and confirm the earlier photo still appears. Choose `重新產生 QR` and confirm a new short code.

## Gotchas

- Automated tests must keep `TUTOR_TEST_MODE=1`. Do not point this path at the real Blob store.
- The phone compresses each photo to a JPEG with long side at most 2048px before upload. Originals over 10MB still show `圖片不可超過 10MB`. Album multi-select still uploads one request per photo.
- The computer never polls. Thumbnails appear only after `🔄 重新整理`, close `收下來`, or resume `收下來`.
- Session QR lifetime is 10 minutes and only blocks new uploads. Uploaded photos stay fetchable for 1 hour. The app deletes photos on dialog close and sweeps photos or sessions older than 1 hour when a new session starts. Do not set Blob `ttlDays`.
- Photo keys include upload timestamp and sequence so a prefix `list` returns send order. Session JSON does not keep a per-photo list.
