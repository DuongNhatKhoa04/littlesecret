# Ticket Writer — hướng dẫn dự án

Tool web 1 trang giúp support viết ticket (Title + Nội dung để copy) và làm checklist setup/training thiết bị có ảnh bằng chứng.

| Tài liệu | Nội dung |
|---|---|
| [README.md](README.md) | Giới thiệu, cách chạy, cách gửi đồng nghiệp. Người mới đọc trước. |
| [docs/ONBOARDING.md](docs/ONBOARDING.md) | Thứ tự đọc code cho bạn mới, câu hỏi tự kiểm tra, bài tập đầu tiên, tính năng đang ẩn. |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Hành vi của tool. Đọc trước khi đổi hành vi; đổi hành vi thì cập nhật trong cùng lần sửa. **Không đánh số lại các mục §**: code, test và tài liệu khác tham chiếu theo số. |
| [docs/CONFIG.md](docs/CONFIG.md) | Cách thêm/sửa loại ticket và checklist setup (schema từng trường). |
| [docs/SECURITY.md](docs/SECURITY.md) | Dữ liệu nằm ở đâu, rủi ro của phone-upload, quy tắc bảo mật khi viết code. Đọc trước khi đụng lưu trữ, clipboard, mạng. |
| [docs/REVIEW.md](docs/REVIEW.md) | Vùng bắt buộc có người duyệt, checklist trước khi gửi bản mới cho đồng nghiệp. |
| [docs/diagrams/](docs/diagrams/) | Sơ đồ HTML: architecture lúc chạy, dependency giữa layer, UML class (port KeyValueStore), sequence gõ Tóm tắt → Kết quả, tree cây thư mục. Đổi kiến trúc thì vẽ lại. |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi. Mỗi lần tăng `version` thì thêm 1 dòng. |
| [tests/README.md](tests/README.md) | Cách chạy test, từng file test kiểm tra gì. |
| [phone-upload/README.md](phone-upload/README.md) | Hướng dẫn người dùng nhận ảnh iPad / iPhone. |

**Bản gốc 1 file** `ticket-writer.html` (version `v2026-10-16.1`) **không nằm trong repo này**. Output chuẩn của nó đã được chụp lại trong `tests/golden-expected.js`: đó là chuẩn để so khi refactor. Muốn sinh lại file này phải đặt bản gốc tại `../ticket-writer.html` (cạnh folder dự án) rồi chạy `tests/tools/generate_golden.py`; không có bản gốc thì **không sửa** `golden-expected.js`.

## Ngôn ngữ

| Phần | Ngôn ngữ |
|---|---|
| Cấu trúc trang | **HTML5** |
| Giao diện | **CSS3** (custom properties, grid/flex, `prefers-color-scheme`) |
| Logic + cấu hình | **JavaScript ES2020**, chạy thẳng trên Chrome/Edge bản hiện tại. Không TypeScript, không framework, không thư viện, không build step. Kiểu dữ liệu ghi bằng **JSDoc**. |
| Tool dev (tùy chọn) | **Python 3** trong `tests/tools/`: chạy test / bấm thử UI bằng Chrome headless. App không cần Python. |
| Tài liệu | **Markdown** |
| Chữ trên giao diện, docs, comment | **Tiếng Việt** |
| Tên file | **kebab-case** tiếng Anh (`ticket-form.js`) |
| Tên biến/hàm/key | **camelCase** tiếng Anh; factory `createXxx`; hằng số `UPPER_SNAKE` |

## Chạy & chia sẻ

- **`index.html` là file chính**: double-click là chạy (giao thức `file://`), không cần server, không cần cài gì.
- Gửi đồng nghiệp: nén **cả folder dự án** (giữ nguyên cấu trúc; sơ đồ dưới gọi là `ticket-writer/`, repo hiện tên `littlesecret/`), bên kia giải nén rồi double-click `index.html`. Không muốn gửi source: `python tests/tools/build_release.py` → gửi 1 file `release/ticket-writer.html` (không commit `release/`). Trước khi gửi: [docs/REVIEW.md](docs/REVIEW.md).
- Vì chạy trên `file://`:
  - Dùng `<script src="...">` thường. **Không** dùng ES module (`type="module"`, `import`/`export`): trình duyệt chặn trên `file://`.
  - **Không** `fetch()`/XHR file trong folder. Cấu hình viết thành file `.js`. (Ngoại lệ: `phone-inbox` gọi `http://127.0.0.1` tới phone-upload; `telegram-bot` gọi `https://api.telegram.org` để gửi Chuyển case, xem docs/SECURITY.md §6. Không thêm host khác.)
  - Mọi đường dẫn là **tương đối** (`src/...`, không có `/` đầu, không có `C:\`).
- **Tính năng chỉ bản cá nhân** (REQUIREMENTS §25): file riêng → đặt `<script>` / `<link>` trong khối `<!-- personal -->` … `<!-- /personal -->` của `index.html`; vài dòng trong file dùng chung → bọc `// personal:start` … `// personal:end`. `build_release.py` cắt cả 2 khỏi bản team và dừng nếu còn sót tên trong `TEAM_FORBIDDEN`.
- Thêm file `.js` mới → thêm `<script>` vào `index.html` đúng vị trí theo layer (xem bên dưới). Quên dòng này thì file không chạy. File config / domain / application mới → thêm cả vào `tests/index.html`.

## Kiến trúc (Clean Architecture)

```
ticket-writer/
├─ index.html                  File chính. Khung HTML + danh sách <script> theo thứ tự layer
├─ styles/                     CSS, mỗi file 1 vùng giao diện
│  ├─ fonts.css · fonts/       font Be Vietnam Pro (woff2 + OFL.txt), nằm trong folder vì chạy file:// không có mạng
│  ├─ tokens.css               màu, bo góc, font (light + dark; data-theme trên <html> = người dùng chọn Sáng/Tối)
│  ├─ palette-pink.css         màu giao diện Hồng (data-palette trên <html>, ghi đè biến của tokens.css)
│  ├─ layout.css · form.css · checklist.css · output.css · dialog.css
├─ config/                     DỮ LIỆU: chỉ khai báo, không có logic
│  ├─ app.js                   version, Loại có sẵn, Kết luận, ký hiệu, nhãn, storage key
│  ├─ notifications.js         danh sách cảnh báo lưu trữ (đầy / không lưu được): level, câu chữ, ngưỡng
│  ├─ tickets/                 VIẾT TICKET: incident.js (Hỗ trợ merchant) · transfer.js (Chuyển case) · pass-case.js (team, trường, câu chữ tin pass case)
│  ├─ setup/                   SETUP / TRAINING
│  │  ├─ catalog.js            danh mục Thiết bị → Hãng → Model, Quy trình (thêm model mới ở đây)
│  │  └─ <device>/<brand>/<flow>/<checklist>.js
│  └─ sms/                     promotion.js (giá, Type Customer, câu chữ) · shipping.js (câu chữ tin báo ship thiết bị) · review.js (bang → chi nhánh → link review, câu mời)
├─ src/
│  ├─ core/                    namespace.js (TW) · registry.js (config đăng ký vào) · ports.js (typedef port)
│  ├─ domain/                  QUY TẮC NGHIỆP VỤ: hàm thuần, không DOM, không storage
│  │                           text · title · ticket · checklist · body · validation · navigation · image-slots · image-archive · template · offline-ticket · backup ·
│  │                           sms · sms-message · sms-segments · csv · ticket-points · shipping · shipping-message · review · review-message · pass-case · pass-case-message · shop-info · caller-line · telegram-message · phone-link · qr-code
│  ├─ application/             USE CASE: store + service, điều phối domain và port
│  │                           context · store · session · session-repository · ticket/navigation/view/image/
│  │                           output/category/template/offline/backup/sms/shipping/review/pass-case/staff/summary-history/tag-history/notice/theme/palette/ticket-points/telegram/phone-service
│  ├─ infrastructure/          ADAPTER: storage (localStorage) · image-store (ảnh trên IndexedDB) · storage-quota (dung lượng) · phone-inbox (lấy ảnh từ phone-upload) · clipboard · screen-capture (chụp màn hình) · ticket-fill (bookmarklet điền ticket) · shop-grab (bookmarklet lấy thông tin tiệm) · telegram-bot (gửi tin vào group, đường duy nhất ra Internet) · zip (ghi file ZIP) · pdf-image · pdf (ghi file PDF) · files
│  ├─ ui/                      GIAO DIỆN: dom (helper, ô nhập + nhãn) · combo (danh sách gợi ý dùng chung) · notice-bar (thanh cảnh báo) · theme-toggle (nút sáng/tối) · palette-picker (chọn màu giao diện) · points-dialog (tính point từ file CSV) · phone-button (nút Nhận ảnh iOS) · phone-dialog (mã QR cho iPad) · picker · ticket-form · category-combo · summary-combo · idea-list ·
│  │                           checklist-view · image-zone · output-view · image-panel · image-viewer ·
│  │                           template-dialog · offline-dialog · backup-buttons · fill-dialog · header · paste-handler · sms-form · shipping-form · review-form · shop-paste (nút Dán thông tin tiệm) · telegram-dialog (nút Gửi Telegram) · pass-case-switches (CBN / FT, VIE / ENG) · pass-case-form
│  └─ main.js                  COMPOSITION ROOT: tạo adapter, inject vào service, gắn UI
├─ tests/                      xem tests/README.md
│  ├─ index.html               double-click để chạy test
│  ├─ *.test.js · golden-*.js
│  └─ tools/*.py               chạy test / bấm thử UI / sinh golden từ terminal
├─ phone-upload/               NHẬN ẢNH IPHONE: phone-upload.bat/.ps1 (server nhỏ PowerShell, chạy riêng) · upload.html (trang cho iPad) · README.md
└─ docs/
```

### Chiều phụ thuộc (bắt buộc)

```
ui ──► application ──► domain ◄── config
            │
            └──► port (interface) ◄── infrastructure implements
main.js: biết tất cả, nối chúng lại
```

| Layer | Được dùng | Cấm |
|---|---|---|
| `config` | `TW.registry` | logic, DOM, storage |
| `domain` | `core`, dữ liệu config truyền vào qua tham số | `document`, `window`, `localStorage`, `navigator`, `Date.now()`, gọi `application`/`ui`/`infrastructure` |
| `application` | `domain`, port được inject | DOM, gọi thẳng `localStorage`/`navigator.clipboard` |
| `infrastructure` | API trình duyệt | quy tắc nghiệp vụ |
| `ui` | `application` (service, store), `domain` chỉ để đọc/hiển thị | đổi state trực tiếp, gọi `localStorage`/clipboard trực tiếp |

Thứ tự `<script>` trong `index.html`: `core` → `config/app.js` → `config/notifications.js` → `config/tickets/*` → `config/setup/catalog.js` → `config/setup/**` → `config/sms/*` → `domain` → `application` → `infrastructure` → `ui` → `main.js`.

### Khuôn 1 file JS

```js
// src/domain/title.js — Ghép title từ Loại + Tóm tắt.
(function (TW) {
  'use strict';

  /**
   * @param {{ categories: string[], summary: string }} input
   * @returns {string}
   */
  function buildTitle({ categories, summary }) { /* ... */ }

  TW.domain.title = { buildTitle };
})(window.TW);
```

File config:

```js
// config/tickets/incident.js — Viết ticket: Hỗ trợ merchant.
(function (registry) {
  'use strict';

  const { addTicket, NOTE } = registry;

  addTicket('incident', { /* ... */ });
})(window.TW.registry);
```

- Mỗi file là 1 IIFE + `'use strict'`. Biến toàn cục duy nhất: `window.TW`.
- **Không** destructure ngay ở tham số IIFE (`function ({ addTicket })`) khi có `'use strict'` bên trong: đó là lỗi cú pháp, cả file không chạy. Destructure ở dòng `const` như trên.
- Mỗi file gắn **đúng 1** thuộc tính vào namespace của layer: `TW.domain.*`, `TW.application.*`, `TW.infra.*`, `TW.ui.*` (riêng `TW.registry` ở core).
- Ưu tiên factory function + closure (`createTemplateService(deps)`) thay cho `class`. Hàm trả về không dùng `this`, nên truyền thẳng làm callback được.

## SOLID áp dụng thế nào

- **S — Single Responsibility**: 1 file = 1 trách nhiệm. Ví dụ ghép title, ghép nội dung, kiểm tra điều kiện copy là 3 file domain riêng; ô chọn Loại, checklist, khối ảnh là 3 view riêng.
- **O — Open/Closed**: thêm loại ticket hoặc checklist = **thêm 1 file config**, không sửa `src/`. Hiện có 2 kiểu mục (nhập ý / Kết luận). Khi cần kiểu thứ 3: tách thành bảng renderer + composer theo `kind`, không nối thêm `if/else`.
- **L — Liskov**: mọi loại ticket và checklist theo cùng 1 schema (docs/CONFIG.md); code xử lý loại nào cũng không cần biết đang là loại gì. Adapter thay thế được nhau (vd storage thật ↔ storage giả trong test).
- **I — Interface Segregation**: port nhỏ, chỉ đúng hàm cần: `KeyValueStore { read(key), write(key, value) }`, `TextClipboard { writeText }`, `ImageClipboard { writeImage, readImages }`, `ImageStore { loadAll, save, clear }`, `StorageQuota { estimate }`, `PhoneInbox { next, info, rotate }`, `ScreenCapture { capture }`, `TicketFill { payload, bookmarkletUrl }`, `ShopGrab { bookmarkletUrl, parse, read }`, `MessageBot { sendText, sendPhotos }`, `FileAdapter { readAsDataUrl, readText, readJson, download, downloadZip, createPdf, downloadPdf }`. Typedef đặt ở `src/core/ports.js`.
- **D — Dependency Inversion**: service nhận port qua tham số factory, không tự tạo. Chỉ `main.js` biết adapter cụ thể nào được dùng.

## Clean code

- File ≤ ~200 dòng, hàm ≤ ~30 dòng. Dài hơn → tách.
- Hàm ≤ 3 tham số; nhiều hơn thì truyền 1 object.
- Tên nói rõ ý định (`missingImageCount`, không `n2`). Hàm bắt đầu bằng động từ (`buildBody`, `isCopyAllowed`).
- Domain là **hàm thuần**: cùng input → cùng output, không sửa tham số đầu vào, không side effect.
- Không magic string/number trong `src/`: đưa vào `config/app.js` hoặc hằng số đầu file.
- Không lặp logic trong `src/`. Riêng `config/setup` **được phép lặp** bước giữa các file để mỗi quy trình đọc độc lập.
- Comment giải thích **tại sao**, không kể lại code làm gì.
- **Không `innerHTML`** với dữ liệu người dùng hoặc config; dùng `textContent` / `createElement`.
- Bắt lỗi ở biên (infrastructure): localStorage/clipboard có thể throw → bắt tại adapter, trả kết quả an toàn. Domain không `try/catch`.
- Không dead code, không `console.log` còn sót, không code "để sau dùng".
- Format: 2 space, nháy đơn, có dấu `;`.

## Không được phá (dữ liệu đã lưu của người dùng)

- **Không đổi key loại** đang có: `incident` `request` `transfer` `setup` `setupPax` `newDb` `setupValor` `setupTraining`. State và template lưu theo key. Gộp loại → khai báo key cũ trong `formerKeys` của loại nhận (vd `request` → `incident`); key cũ không được dùng lại.
- **`id` mục checklist duy nhất trong toàn dự án**: tick/N/A lưu chung theo id. Không đổi id đang có; bỏ bước thì xóa mục.
- **Key mục ticket dùng chung giữa các loại**: cùng key = cùng ý nghĩa (chi tiết ở docs/CONFIG.md).
- Không đổi `storageKey`, `templateKey`, `categoryKey`, `staffKey`, `techNameKey`, `themeKey`, `paletteKey`, `telegramTokenKey`, `phoneKey`, `imageDbName`. Thêm dữ liệu lưu mới → thêm trường, vẫn đọc được bản cũ.
- Mỗi lần sửa bất kỳ file nào: tăng `version` trong `config/app.js`, dạng `vYYYY-MM-DD.N`.

## Nội dung checklist

- Giữ nguyên chữ người dùng viết (kể cả viết tắt, từ chuyên môn). Thấy lỗi chính tả hay link nghi sai thì **báo**, không tự sửa.
- Mỗi setup có 2 quy trình **Ship mới** (`new`) và **Replace** (`replace`), luôn là file riêng, không gộp bằng if/else.

## Không tự ý sửa

Những file / vùng dưới đây chỉ sửa khi người dùng yêu cầu rõ; thấy cần sửa thì **báo và hỏi trước**:

| File / vùng | Vì sao |
|---|---|
| `tests/golden-expected.js` | Sinh tự động từ bản gốc, là chuẩn so output. Bản gốc không có trong repo nên không sinh lại được. |
| Câu chữ trong `config/setup/**`, `config/sms/*`, `config/tickets/*` | Nội dung nghiệp vụ người dùng viết (xem Nội dung checklist). |
| `ticketFill`, `shopGrab` trong `config/app.js` | Selector của trang ticket system bên ngoài; đổi thì mọi người phải kéo lại bookmark. |
| `telegram` trong `config/app.js`, `chatId` trong `config/tickets/pass-case.js`, `telegram-bot.js` | Gửi dữ liệu ra Internet; sai `chatId` = gửi nhầm group. Không bao giờ ghi token bot vào file nào. Xem docs/SECURITY.md §6. |
| Các key lưu trữ, `id` mục checklist, key loại | Xem Không được phá. |
| `phone-upload/phone-upload.ps1` | Mở port mạng trên máy công ty; đổi phải đọc [docs/SECURITY.md](docs/SECURITY.md) và có người duyệt ([docs/REVIEW.md](docs/REVIEW.md)). |
| Số mục § trong `docs/REQUIREMENTS.md` | Code, test, tài liệu tham chiếu theo số. Thêm mục mới thì đánh số tiếp theo. |
| File người dùng đang sửa dở (có thay đổi chưa commit mà không phải do mình) | Không ghi đè cả file; sửa đúng chỗ bằng Edit, hoặc hỏi trước. |

## Kiểm tra sau khi sửa

1. Double-click `tests/index.html` (hoặc `python tests/tools/run_tests.py`): tất cả test xanh. Sửa `domain`/`application` → thêm hoặc cập nhật test.
2. Double-click `index.html`, mở DevTools Console: không có lỗi. Có Python thì chạy thêm `python tests/tools/smoke_ui.py` (bấm thử UI, báo lỗi JS); đổi UI thì cập nhật kịch bản `tests/tools/smoke_ui.js`.
3. Đi qua mọi loại ticket và mọi nhánh Thiết bị → Hãng → Model → Quy trình: hiện đúng mục/checklist.
4. Loại vừa sửa: nhập thử → Kết quả đúng REQUIREMENTS §8, nút Copy nội dung khóa/mở đúng §9.
5. localStorage có sẵn từ bản trước (ticket đang nhập, template) vẫn load đúng.
6. Khi refactor: Title + Nội dung phải giống từng ký tự với output bản gốc đã chụp trong `tests/golden-expected.js` cho cùng input, ngoại lệ: dòng `Model:` của ticket setup (REQUIREMENTS §14.3), loại Hỗ trợ merchant (REQUIREMENTS §14.5) và các chỗ đổi config checklist có chủ đích, ghi trong `CHANGED_SINCE_ORIGINAL` của `tests/golden.test.js` (REQUIREMENTS §14.4). Các ca này nằm trong test golden.
7. Tăng `version` trong `config/app.js` và thêm 1 dòng vào [CHANGELOG.md](CHANGELOG.md).
8. Trước khi gửi bản mới cho đồng nghiệp: làm theo checklist trong [docs/REVIEW.md](docs/REVIEW.md).
