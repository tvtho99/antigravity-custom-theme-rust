# Antigravity Custom Theme Engine — Rust Edition (`agy-theme`)

Bản viết lại hoàn toàn bằng **Rust thuần** từ [antigravity-custom-theme-skill](https://github.com/giakiet22102006/antigravity-custom-theme-skill) nhằm đạt **tốc độ biên dịch tức thì** và **tiết kiệm RAM tối đa** — loại bỏ hoàn toàn yêu cầu cài Node.js >= 22, Python 3.9+, Pillow, và `wscript.exe`/`silent-start.vbs`.

## So sánh hiệu năng & RAM (Đo thực tế trên Windows)

| Hạng mục | Bản gốc (Node.js + Python) | Bản Rust (`agy-theme`) |
| :--- | :--- | :--- |
| **Runtime yêu cầu** | Node.js >= 22 + Python 3.9+ + Pillow + `wscript.exe` | **Không cần runtime** (binary native độc lập) |
| **RAM daemon chạy ngầm (Idle / Active)** | ~45 – 75 MB (V8 heap) | **~1.0 MB Working Set (~0.8 MB Private RAM)** |
| **CPU / GPU daemon** | Cao hơn (V8 GC & event loop) | **0.00% CPU / 0.000% GPU** (3 threads) |
| **Thời gian build payload (5 theme + 2K WebP)** | ~300 – 800 ms (Python startup + Pillow) | **~4 ms** |
| **Kích thước binary release** | Node runtime (~80 MB+) | **`agy-theme-daemon.exe` 1.13 MB** / **`agy-theme.exe` 1.22 MB** |
| **Khởi chạy ngầm Windows** | `wscript.exe` + `silent-start.vbs` | **Windows Task Scheduler (`AntigravityCustomTheme`)** chạy trực tiếp `agy-theme-daemon.exe` (`windows_subsystem = "windows"`, tách biệt khỏi Antigravity, tắt/mở app không mất theme) |
| **Đồng bộ nhiều cửa sổ** | Re-inject lại toàn bộ payload (~700 KB+) | **Delta sync ~150 byte** qua `applyTheme(..., { skipSave: true })` |
| **CSS inject trong Electron** | Trùng chuỗi ảnh nền base64 (~1.38 MB), 7 rule `:has()`, 7 lớp `will-change` | **Đổi sang `blob:` URL chỉ còn ~30 KB (giảm 45×)**, **0 `:has()`**, **0 live blur**, **bỏ `Runtime.enable`** tránh giữ V8 console heap |
| **Quản lý script hot-reload** | Dễ tích tụ document script cũ | Tự dọn `Page.removeScriptToEvaluateOnNewDocument` trước khi nạp bản mới |

## Cải tiến tối ưu RAM & FPS thêm trong `engine/core.js`

Ngoài việc viết lại toàn bộ backend/CLI/daemon bằng Rust, `engine/core.js` (chạy bên trong DOM Electron) cũng đã được tối ưu sâu:

- **LRU Cache tối đa 4 mục + debounce 80ms cho `syncPrebakedGlass`**: Kéo thanh trượt Dim/Blur không còn tạo hàng chục canvas blur tồn đọng trong RAM; giải phóng bộ nhớ canvas ngay sau khi encode.
- **Debounce lưu config (200ms) + cờ `skipSave`**: Tránh spam ghi ổ cứng & gửi hàng chục sự kiện CDP mỗi giây khi kéo slider.
- **Tự động nén ảnh nền custom upload (max 2560px WebP)**: Không còn làm tràn `localStorage` hay phình to `theme_config.json` khi upload ảnh PNG 4K.
- **Cắt reflow layout khi AI đang stream**: `MutationObserver` chỉ tính lại `getBoundingClientRect()` khi kích thước đổi (`ResizeObserver`) hoặc trạng thái browser hole/side panel thay đổi, không ép layout reflow 60 lần/giây khi AI stream chữ.
- **Chống rò rỉ DOM listener**: Gắn listener `keydown` của modal với `AbortController.signal` để dọn sạch hoàn toàn khi hot-reload hoặc uninstall.
- **Gemini Quota HUD biến hình theo từng nhân vật & bộ phim Anime**: Tự động đồng bộ biểu tượng, họa tiết nền, màu thanh năng lượng & nhãn theo từng ảnh nền đang hiển thị — **Itachi** (Mangekyou Sharingan + trăng máu & lông quạ + `5-HOUR CHAKRA` / `1-WEEK MANGEKYOU`), **Kakashi** (tia sét Chidori / Kamui + `5-HOUR CHIDORI` / `1-WEEK KAMUI`), **Your Name / Kimi no Na wa** (dây bện đỏ *Musubi* & sao chổi *Tiamat* tách đôi + `5-HOUR MUSUBI` / `1-WEEK KATAWARE` & `5-HOUR TIAMAT` / `1-WEEK STARFALL`), và các preset Pure-CSS (ngôi sao 4 cánh & chòm sao), kèm nút **⏭ Đổi nhanh** và **↻ Sync 1-click** thuần UI/DOM (0 live blur, 0 chọc API nội bộ).
- **Tự đổi trọn bộ ảnh 2K + giao diện & Quota HUD mỗi 5 phút không lag (`Auto 5m`)**: Xoay vòng trọn bộ **14 ảnh 2K Itachi, Kakashi & Your Name**, pre-decode trên luồng phụ (`Image.decode()`), bỏ hoàn toàn forced layout reflow (chỉ **`1.5–2.5 ms`** trên idle frame `requestIdleCallback`), có mốc wall-clock dự phòng chống throttle khi chuyển cửa sổ/sleep, cache 10 mục pre-baked L-glass (`< 200 KB`), tự tạm dừng khi ẩn cửa sổ (**0% CPU nền**), chỉnh chu kỳ (`Off / 2m / 5m / 10m / 15m / 30m`) hoặc bấm `⏭` ngay trên card Quota.
- **Compact Sidebar (`Compact Sidebar`)**: Ẩn gọn 3 mục `Automations`, `Customizations` và `Custom theme` khỏi đỉnh sidebar để danh sách Project rộng hơn (+110px); chuyển nút mở **Custom Theme Studio (`✨`)** lên thanh Titlebar cạnh Gemini Quota (vẫn bật lại bất cứ lúc nào trong Custom Theme Studio hoặc mở qua `Settings → Appearance`).
- **AI Card (tắt mặc định)** để chữ của câu trả lời AI hiển thị trực tiếp trên nền trong khi khối code và bảng vẫn có khung. Bật AI Card trong Custom Theme Studio để dùng nền card.

## Preset đi kèm sẵn (`themes/themes.json` — 18 Presets)

1. **`Itachi Blood Moon`** *(mặc định)* — Ảnh 2K Itachi ANBU trước trăng máu bốc lửa + Sharingan ornament
2. **`Itachi Night Sharingan`** — Ảnh 2K Itachi góc nghiêng đêm mưa + mắt Sharingan đỏ rực
3. **`Itachi Mangekyou Crows`** — Ảnh 2K cận cảnh Mangekyou Sharingan & lông quạ ánh trăng
4. **`Itachi Crimson Art`** — Ảnh 2K tranh sơn dầu đỏ rực Itachi Uchiha phong cách painterly
5. **`Kakashi ANBU Frost`** — Ảnh 2K Kakashi ANBU nhấc mặt nạ cáo, mắt xanh băng & Sharingan đỏ
6. **`Kakashi Kamui Sharingan`** — Ảnh 2K Kakashi kéo băng trán cùng nền Mangekyou Kamui đỏ
7. **`Kakashi Konoha Sunset`** — Ảnh 2K Kakashi & Team 7 trên mái ngói làng Lá chiều hoàng hôn (Top #1 Wallhaven)
8. **`Kakashi Team Minato`** — Ảnh 2K Kakashi trẻ cùng Team Minato phố đèn lồng làng Lá lúc chạng vạng (Top #2 Wallhaven)
9. **`Your Name Kataware Twilight`** — Ảnh 2K Taki & Mitsuha trên miệng núi lửa giờ hoàng hôn *Kataware-doki* + Musubi Kumihimo ornament & Composer frame riêng
10. **`Your Name Comet Tiamat`** — Ảnh 2K sao chổi *Tiamat* xanh ngọc/tím hồng rực sáng trên biển mây chiều + Comet Tiamat ornament & Composer frame riêng
11. **`Your Name Starfall Musubi`** — Ảnh 2K Taki & Mitsuha ôm nhau dưới dải ngân hà & dải lụa định mệnh *Musubi* + Musubi ornament & Composer frame riêng
12. **`Your Name Split Horizon`** — Ảnh 2K khung trời phân đôi Tokyo & Itomori cùng vệt sáng giao thoa thời không + Comet ornament & Composer frame riêng
13. **`Your Name Suga Shrine`** — Ảnh 2K bậc thang đền *Suga* ngập nắng hè Tokyo chế độ **Light Glass (`isLight: true`)** + Shrine Kumihimo ornament & Daylight Composer frame riêng
14. **`Your Name Itomori Night`** — Ảnh 2K đồi cỏ đêm Itomori tĩnh lặng và sao băng tách đôi + Comet Tiamat ornament & Midnight Composer frame riêng
15. **`Midnight Obsidian`** — Pure-CSS gradient tím/xanh siêu nhẹ (0 ảnh)
16. **`Cyber Neon Pulse`** — Pure-CSS cyberpunk cyan/magenta phát sáng (0 ảnh)
17. **`Ember Crimson`** — Pure-CSS obsidian ấm + cam/đỏ hổ phách (0 ảnh)
18. **`Kyoto Matcha Light`** — Chế độ **Light Glass (`isLight: true`)** ban ngày chữ đậm dễ đọc (0 ảnh)

## Hướng dẫn cài đặt & sử dụng nhanh (Windows)

### Cách 1: Click đúp `agy-theme.bat` (Khuyên dùng — không cần gõ lệnh)

1. Tải/clone repo về máy (cần cài sẵn [Rust](https://rustup.rs/) để tự build lần đầu).
2. **Double-click vào file [`agy-theme.bat`](agy-theme.bat)** ở thư mục gốc:
   - Lần đầu mở, file `.bat` sẽ tự chạy `cargo build --release --locked` nếu chưa có binary.
   - Hiện menu tiếng Việt với đầy đủ chức năng:
     - **`[1]` Cài đặt & chạy ngầm tự động**: build payload (`~4 ms`), đăng ký & bật **Windows Scheduled Task (`AntigravityCustomTheme`)** chạy tách biệt khỏi Antigravity.
     - **`[2]` Build lại theme**: sau khi sửa `themes/themes.json` hoặc thêm ảnh nền mới (daemon đang chạy sẽ tự hot-reload trong ~150 ms).
     - **`[3]` Kiểm tra trạng thái & RAM thực tế** (`status`).
     - **`[4]` Kiểm tra live trên Antigravity** (`verify` — xác nhận `themeActive: true`, `hasLiveBlurRule: false`).
     - **`[5]` Xem danh sách preset** (`themes`).
     - **`[6]` Chế độ Watch Themes**: tự động rebuild + hot-reload mỗi khi bạn lưu `themes/themes.json` hoặc `engine/core.js`.
     - **`[7]` Tạm dừng daemon** (`stop`).
     - **`[8]` Gỡ cài đặt sạch sẽ** (`uninstall` — xoá Scheduled Task, dừng daemon và khôi phục giao diện mặc định).
     - **`[9]` Build lại binary Rust** (`cargo build --release --locked` an toàn — tự dừng daemon trước để không bị khóa file `.exe`).
3. Khi daemon đã chạy, thiết lập [phiên thử CDP riêng](#phiên-thử-cdp-riêng) để áp theme.

> `agy-theme.bat` cũng hỗ trợ truyền tham số trực tiếp từ CMD/PowerShell, ví dụ: `agy-theme.bat install`, `agy-theme.bat build`, `agy-theme.bat status`, `agy-theme.bat verify`, `agy-theme.bat uninstall`.

### Cách 2: Dùng trực tiếp dòng lệnh (`agy-theme.exe`)

#### 1. Biên dịch bản Release (chỉ cần chạy 1 lần)

```powershell
cargo build --release --locked
```

Tạo ra 2 file thực thi siêu gọn:
- `target\release\agy-theme.exe` — Công cụ CLI đầy đủ
- `target\release\agy-theme-daemon.exe` — Daemon chạy ngầm không cửa sổ console

#### 2. Cài đặt & chạy ngầm tự khởi động cùng Windows

```powershell
.\target\release\agy-theme.exe install
```
*(Hoặc dùng wrapper `powershell -File scripts\install-win.ps1`)*

Lệnh `install` sẽ tự động:
1. Biên dịch lại `dist\theme_payload.js` và các gói `dist\channels\*.js` mới nhất từ `engine/` và `themes/`.
2. Giữ nguyên các shortcut Antigravity. Nếu dùng bản cũ từng sửa shortcut, kiểm tra thuộc tính Target và chỉ bỏ cờ debugging do lần cài cũ thêm.
3. Đăng ký & khởi chạy ngay **Windows Scheduled Task (`AntigravityCustomTheme`)** chạy trực tiếp `agy-theme-daemon.exe` tách biệt khỏi vòng đời Antigravity (tự fallback sang Startup `.lnk` nếu không có quyền Task Scheduler; dùng `--no-startup` nếu chỉ muốn chạy phiên hiện tại).
4. Xác nhận PID + lượng RAM tiêu thụ của daemon.

#### 3. Các lệnh CLI hữu ích

```powershell
# Biên dịch lại payload sau khi sửa themes/themes.json (~4 ms, daemon tự hot-reload)
.\target\release\agy-theme.exe build

# Xem danh sách preset đang có
.\target\release\agy-theme.exe themes

# Kiểm tra trạng thái daemon, RAM thực tế & cổng CDP
.\target\release\agy-theme.exe status

# Kiểm tra trực tiếp trên cửa sổ Antigravity đang mở (Zero Live Blur, themeActive...)
.\target\release\agy-theme.exe verify

# Chạy daemon chế độ dev (tự rebuild + hot-reload mỗi khi sửa themes.json / core.js)
.\target\release\agy-theme.exe daemon --watch-themes

# Bật / tắt nhanh daemon ngầm
.\target\release\agy-theme.exe start
.\target\release\agy-theme.exe stop

# Gỡ cài đặt sạch sẽ & khôi phục giao diện mặc định
.\target\release\agy-theme.exe uninstall
```

Dùng `uninstall --no-startup` với cùng `--root` để dừng phiên đã cài bằng `install --no-startup` và khôi phục giao diện của phiên đó. Lệnh giữ các đăng ký tự khởi động hiện có.

### 4. macOS / Linux

```bash
cargo build --release --locked
./target/release/agy-theme install
# hoặc: bash scripts/install-unix.sh
```

### Launcher một chạm trên Windows

Nhấp đúp **[launch-antigravity.bat](launch-antigravity.bat)** để mở Antigravity bằng tài khoản Windows hiện tại. Launcher tìm bản cài ở `%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe`. Khi dùng đường dẫn cài khác hoặc muốn chuyển cấu hình cũ sang tài khoản hiện tại, chạy một lần lệnh sau.

```powershell
cargo build --release --locked
.\target\release\agy-theme.exe configure-launcher --app "C:\Antigravity\Antigravity.exe"
```

Launcher giữ hồ sơ Electron trong `%LOCALAPPDATA%\AntigravityCustomTheme\profile`. Đăng nhập Antigravity trong cửa sổ launcher nếu được yêu cầu. Launcher dùng chung daemon của checkout với task tự khởi động của Windows. Cổng CDP lắng nghe loopback. Khi cổng UI đổi, daemon xác minh language server đi kèm trước khi áp theme.

Chạy `status`, `verify` hoặc `stop` từ checkout. Nếu cấu hình `--test-user <tài khoản cục bộ>` để dùng RunAs, truyền `--root "$env:LOCALAPPDATA\AntigravityCustomTheme\runtime"` từ tài khoản đó để kiểm tra hoặc dừng daemon riêng.

Launcher yêu cầu bản upstream sạch và từ chối cấu trúc gói có wrapper BetterGravity. Thư mục `.bettergravity/backups` có thể còn lại sau khi gỡ. Tài khoản thử trên cùng host vẫn chia sẻ mạng loopback với các tiến trình khác. Dùng VM nếu cần cô lập cả mạng và tài khoản.

Trình cài đặt tự khởi động ghi `agy-installation.json` để đối chiếu đăng ký dịch vụ hoặc shortcut daemon khi nâng cấp và gỡ. Installer báo nếu tài nguyên đã được chỉnh sửa và giữ mục đó để người dùng xem lại.


### Phiên thử CDP riêng

Sau khi nâng cấp từ bản cũ, chạy `agy-theme build` để tạo lại payload bằng engine mới.

Mở Antigravity trong hồ sơ thử đã xác minh theo phiên bản và hệ điều hành đang dùng. Thiết lập ba biến môi trường sau để chọn phiên.

| Biến | Giá trị |
| --- | --- |
| `AGY_PORT_FILE` | Đường dẫn tuyệt đối đến `DevToolsActivePort` trong hồ sơ thử riêng. Daemon từ chối hồ sơ mặc định. |
| `AGY_CDP_EXECUTABLE` | Đường dẫn tuyệt đối đến executable Antigravity đã cài. |
| `AGY_CDP_APP_ORIGIN` | Origin HTTP(S) chính xác của UI trong phiên thử, dạng `https://127.0.0.1:<port>`. Cổng UI có thể khác cổng CDP. |

Chạy `agy-theme configure-session` với ba biến đã thiết lập để lưu cấu hình cho daemon tự khởi động sau đăng nhập. Daemon đọc `agy-cdp-session.json` từ checkout đã chọn. Ba biến môi trường đặt cùng lúc sẽ ưu tiên hơn tệp đã lưu. Nếu origin UI thay đổi, cập nhật nó rồi chạy lại `configure-session`. Daemon dùng cấu hình đã lưu sẽ đọc lại khi quét, không cần khởi động lại.

Dùng dữ liệu và tài khoản thử. Cổng CDP loopback vẫn cho tiến trình cục bộ khác kết nối nếu có quyền. `status` cho biết còn thiếu thiết lập hoặc không xác minh được phiên. Sau khi thử, thoát hẳn phiên Antigravity debug để đóng cổng. Build payload và liệt kê preset có thể chạy độc lập.

Ảnh HTTPS bên ngoài cần xác nhận trước khi tải và máy chủ ảnh cần hỗ trợ CORS. Trong Custom Theme Studio, chọn **Restore Saved Images** để chuyển URL ảnh cũ thành dữ liệu ảnh đã lưu, hoặc chọn **Restore Preset Images** để nạp ảnh HTTPS của preset đang dùng trong cửa sổ hiện tại. Tệp ảnh cục bộ và dữ liệu ảnh hợp lệ đã lưu vẫn dùng được. Nếu cấu hình cũ hỏng hoặc vượt giới hạn, bản trên đĩa được giữ nguyên để khôi phục.

## Cấu trúc dự án

```text
antigravity-custom-theme-rust/
├── agy-theme.bat               # Launcher 1-click menu tương tác cho Windows (tự build nếu thiếu binary)
├── Cargo.toml                  # Crate thuần Rust (không cần C compiler / MinGW PATH)
├── SKILL.md                    # Định nghĩa Antigravity Agent Skill bản Rust
├── README.md
├── LICENSE                     # MIT
├── references/
│   └── theme-schema.md         # Schema themes.json & ghi chú DOM
├── themes/
│   ├── themes.json             # 5 preset dark + light glass
│   └── assets/                 # Hình nền & SVG ornament
├── engine/
│   └── core.js                 # Engine CSS/DOM Zero Live Blur đã tối ưu RAM/FPS
├── src/
│   ├── lib.rs                  # Khai báo module & UTC timestamp zero-dep
│   ├── main.rs                 # CLI `agy-theme`
│   ├── bin/daemon.rs           # Daemon ẩn console `agy-theme-daemon`
│   ├── ws.rs                   # RFC 6455 WebSocket client thuần Rust (zero-dep, streaming mask 8 KB)
│   ├── cdp.rs                  # Local HTTP/1.1 + CDP evaluate / verify / cleanup
│   ├── builder.rs              # Trình biên dịch payload thuần Rust (EXIF, Lanczos3, WebP/JPEG, SVG)
│   ├── daemon.rs               # CDP daemon tiết kiệm RAM (on-demand read, delta sync, trim working set)
│   ├── installer.rs            # Cài đặt / gỡ đăng ký daemon trên Windows, macOS và Linux
│   ├── config.rs               # Ghi atomic theme_config.json & xoay vòng daemon.log
│   ├── paths.rs                # Tự nhận diện repo root & DevToolsActivePort đa nền tảng
│   └── sys.rs                  # Win32 / Unix PID, memory stats, detached spawn, working-set trim
├── scripts/
│   ├── install-win.ps1         # Wrapper PowerShell gọi `agy-theme install`
│   └── install-unix.sh         # Wrapper Bash gọi `agy-theme`
├── tests/
│   └── integration_tests.rs    # Unit & integration tests (RFC 6455, builder, raster resize, mock CDP)
└── dist/                       # Output đã biên dịch (`dist/theme_payload.js`, gitignored)
```

## License

MIT
