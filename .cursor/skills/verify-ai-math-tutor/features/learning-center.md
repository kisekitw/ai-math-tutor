# Learning center, cropper, and problem switcher

A student crops one problem from a photo, tags it as homework or an exam, and later reopens saved problems from the learning center.

## Sub-features

- `crop-before-import` shows the cropper after a photo or file is chosen.
- `source-kind` tags the problem as `作業` or `試卷`.
- `learning-center` lists saved problems after the first import.
- `problem-switcher` moves between saved problems without mixing turns or canvas ink.
- `session-persist` restores the learning center list after reload.

## How to get to it (user POV)

- Open `/` and choose `拍照` or `選擇圖片`.
- On the cropper, optionally choose `試卷`, then choose `框選這題並開始` or `直接用整張`.
- Choose `← 學習中心` to see saved problems.
- Use `<` `第 k / N 題` `>` to switch problems.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`.

- **See cropper.** Set `e2e/fixtures/problem.png` on `problem-file-input`. Heading `框選這一題` is visible, with `作業`, `試卷`, `框選這題並開始`, `直接用整張`, and `取消`.
- **Crop one worksheet problem.** Set `e2e/fixtures/elementary-worksheet.jpg` on `problem-file-input`. Choose `試卷`. Drag `crop-handle-nw`, `crop-handle-ne`, `crop-handle-sw`, and `crop-handle-se` so the box covers problem 8. Choose `框選這題並開始`. The import image is smaller than 60% of the worksheet width and height.
- **Import one cropped exam.** Choose `試卷`, then `框選這題並開始`. Topic `一元一次方程式` and `第 1 / 1 題` appear.
- **Reload.** Open `/` again. Heading `學習中心` is visible, with the `試卷` pill and the extracted problem text.
- **Import a second problem.** From the learning center, upload the fixture again and choose `直接用整張`. The switcher shows `第 2 / 2 題`.
- **Switch back.** Choose `上一題`. The first problem's tutor turns return, and the canvas does not keep the other problem's ink.

## Gotchas

- After a file is chosen, import does not start until the cropper confirm button is clicked.
- The first visit with no saved problems still shows `拍下或上傳數學題`.
- `problem-file-input` exists on both the empty card and the learning center.
