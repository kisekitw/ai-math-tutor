# Import a problem

A student photographs or uploads a math problem, crops one question, and enters the tutoring workspace with a topic chip.

## Sub-features

- `import-empty` shows the centered dropzone.
- `import-file` accepts JPG, PNG, or WebP up to 5MB.
- `import-crop` asks the student to crop one problem before recognition.
- `import-collapse` keeps problem detail behind `展開題目`.

## How to get to it (user POV)

- Open `/`.
- Choose `拍照`, `選擇圖片`, or `用手機拍照`.
- Drop an image on the dropzone card.
- On the cropper, choose `框選這題並開始` or `直接用整張`.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`.

- **See empty state.** Open `/`. Heading `拍下或上傳數學題` is visible, with `拍照` and `選擇圖片`.
- **Upload fixture.** Set `e2e/fixtures/problem.png` on `problem-file-input`. Heading `框選這一題` appears.
- **Confirm crop.** Choose `直接用整張` or `框選這題並開始`. Topic `一元一次方程式` and badge `解題中` appear.
- **See collapsed preview.** While collapsed, `problem-preview` shows the extracted problem text beside `展開題目`.
- **Open problem.** Choose `展開題目`. The imported image and extracted problem text appear.

## Gotchas

- The file input is visually hidden. Target `problem-file-input`.
- Images over 5MB must show `圖片不可超過 5MB。`.
- After the first saved problem, `/` opens `學習中心` instead of the empty dropzone.
