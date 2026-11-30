# Kế hoạch sửa lỗi an toàn cho Antigravity Custom Theme

**Phạm vi.** Sửa 4 phát hiện P1 và 3 phát hiện P2 từ lượt review commit `74e65d0`. Giữ luồng build, CLI, cài/gỡ, chạy nền, hot reload và các tính năng giao diện hiện có. Các bước dưới đây là tiêu chí thực thi và nghiệm thu, với thứ tự phụ thuộc ghi ở từng mục.

**Thiết kế.** Tách vòng đời daemon và quyền tiếp cận phiên Antigravity. Các lệnh dùng chung một bộ xác minh CDP. Chỉ tài liệu Antigravity đã xác minh được nhận cấu hình và yêu cầu ghi cấu hình. Dùng thư mục người dùng để lưu trạng thái cài đặt, cấu hình đã kiểm tra và thông tin cần để hoàn nguyên.

**Mốc hiện tại.** Windows x64 với Rust 1.100 đã build release và qua 8/8 test. Payload build được và chứa 12 preset, `Itachi Blood Moon` đứng đầu. Rustfmt và Clippy strict đang báo lỗi. Chưa có kết quả live trên Antigravity hoặc kết quả runtime Linux/macOS.

## Nguyên tắc tương thích

- Giữ `build` với `--themes`, `--engine`, `--out`, `--max-dim` và giữ `themes`, `verify`, `status`, `daemon`, `start`, `stop`, `install`, `uninstall`. Giữ `--root`, `--no-startup`, `--watch-themes` và các wrapper Windows/Unix. `AGY_PORT_FILE` tiếp tục chọn nguồn khám phá phiên trong phạm vi kiểm tra danh tính mới. Giữ `AGY_CONFIG_PATH` và `AGY_ROOT_DIR`.
- Tiếp tục dùng JSON cấu hình cũ, ID localStorage và thứ tự preset. Giữ ảnh wallpaper/avatar tùy chỉnh, định dạng ảnh hiện có và điều khiển UI. Lưu nguyên bản sao khi cần sửa cấu hình cũ hoặc có dữ liệu vượt giới hạn mới. Không sao chép token, phiên đăng nhập hay toàn bộ hồ sơ Antigravity mặc định sang hồ sơ debug.
- Giữ tự khởi động daemon theo tài khoản người dùng. Trên Windows, người dùng mở phiên có theme qua launcher riêng có thể ghim. Lần cài mới và `--no-startup` không sửa shortcut Antigravity thường. Các chính sách này là thay đổi dự kiến về cách mở phiên có theme.
- Giữ định dạng log xoay vòng và phản hồi CLI hữu ích. Không ghi nội dung cấu hình, ảnh, token phiên, hoặc query string của target vào log lỗi.
- Dùng Rust 1.88 làm mốc tương thích cần đo, vì `image 0.25.10` khai báo mức này và repo chưa khai báo MSRV. Chạy baseline bằng toolchain đó trước khi cố định mốc. Nếu baseline qua, dùng primitive hoặc dependency hỗ trợ mức này. `std::fs::File::lock` cần Rust 1.89, nên không dùng để âm thầm nâng MSRV.

## 0. Chốt hợp đồng tương thích CDP trên bản Antigravity thật

**Tệp và đầu ra.** Tạo fixture metadata CDP đã làm sạch trong `tests/fixtures/` và ghi ma trận phiên bản, nền tảng vào tài liệu kiểm thử. Chỉ dùng hồ sơ thử, workspace mẫu và tài khoản thử nếu đăng nhập cần thiết.

- [ ] Chụp baseline cho `build`, `themes`, `status`, `verify`, attach lại, hot reload và hai cửa sổ. Ghi kích thước payload, thời gian apply, RAM idle và RAM khi mở hai cửa sổ trên cùng máy. Lưu URL/schema và dấu hiệu nhận diện workbench/launchpad/manager, đồng thời giữ các trường hợp split browser cần loại.
- [ ] Thử launcher riêng trên Windows, macOS và Linux. Kiểm tra bản đóng gói thực tế có tôn trọng hồ sơ riêng, chạy song song với hồ sơ thường và mở lại đúng phiên sau lần thoát hoàn toàn hay không. Kiểm tra quyền tài khoản thử có chạy được Project, chat và Settings → Models & Usage. Xác nhận đúng tiến trình Electron, địa chỉ lắng nghe và dấu vết khởi động. Fixture chỉ lưu dữ liệu thử đã làm sạch.
- [ ] Ưu tiên CDP qua pipe riêng do launcher sở hữu nếu bản đóng gói hỗ trợ đầy đủ việc mở lại ứng dụng, daemon độc lập và các tính năng UI. Nếu pipe không đáp ứng, dùng TCP loopback chỉ trong hồ sơ thử riêng với launcher phải được chọn chủ động, sau khi xác minh chủ sở hữu kết nối ở mức hệ điều hành. Cổng ngẫu nhiên và định danh browser lấy từ tệp khám phá không phải cơ chế xác thực client.
- [ ] Ghi quyết định transport theo nền tảng sau khi thử. Nếu không chứng minh được cô lập phiên hoặc danh tính kết nối, dừng nghiệm thu live cho cấu hình đó. Chỉ tiếp tục trên VM/tài khoản hệ điều hành dành riêng hoặc khi upstream có cơ chế phù hợp. Không tự chuyển về hồ sơ chính khi launcher gặp lỗi.

Tài liệu nền cho bước này. [Electron về remote debugging](https://www.electronjs.org/docs/latest/api/command-line-switches#--remote-debugging-portport) · [Khuyến nghị cô lập hồ sơ của Chrome](https://developer.chrome.com/blog/remote-debugging-port) · [Win32 TCP endpoint ownership](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable) · [Rust file lock](https://doc.rust-lang.org/std/fs/struct.File.html#method.try_lock)

## 1. Dừng và khởi động đúng daemon

**Sửa tại.** `src/sys.rs`, `src/daemon.rs`, `src/installer.rs`, `src/paths.rs` và test vòng đời. Làm được song song với bước 0, nhưng phải xong trước trình cài.

- [ ] Viết test cho tệp PID cũ, PID trùng với tiến trình không liên quan, tiến trình kết thúc giữa hai thao tác, hai lệnh start cùng lúc và stop quá hạn. Test từ chối tiến trình lạ bằng bộ điều khiển giả hoặc tiến trình con fixture tự tạo.
- [ ] Dùng khóa liên tiến trình giữ suốt vòng đời daemon theo root chuẩn hóa. Lưu PID, đường dẫn executable, thời điểm tạo và định danh root để chẩn đoán. Đường stop ưu tiên yêu cầu shutdown qua kênh IPC theo tài khoản người dùng, có xác minh instance. Trên Windows, nếu cần thực hiện hành động qua process handle, kiểm tra và dùng cùng handle. Trên Unix, dùng điều khiển từ service/IPC hoặc tham chiếu tiến trình ổn định mà nền tảng hỗ trợ. Tệp PID trần của bản cũ chỉ dùng để chẩn đoán.
- [ ] `start` chỉ thành công khi đúng instance đã sẵn sàng. Giữ chế độ thay phiên daemon khi đổi `--watch-themes`, chờ shutdown xác nhận trước khi spawn. `stop` báo nếu daemon còn sống, tránh xóa dấu vết khi stop thất bại. Giữ PID/RAM trong `status`. Khóa do hệ điều hành tự nhả khi tiến trình chết.
- [ ] Nghiệm thu. Hai lần start đồng thời để lại đúng một daemon. Stop hai lần có kết quả nhất quán. Tiến trình fixture không liên quan vẫn sống. Ctrl+C ở foreground dọn phiên và chỉ instance đang sở hữu mới có quyền dọn metadata của mình.

## 2. Giới hạn transport và tài nguyên mạng

**Sửa tại.** `src/cdp.rs`, `src/ws.rs`, test HTTP/WebSocket. Có thể làm phần parser độc lập, quyết định transport phát hành phụ thuộc bước 0.

- [ ] Viết test chấp nhận phản hồi hợp lệ có `Content-Length`, chunked và keep-alive. Thêm test với phản hồi khai báo quá giới hạn, phản hồi thiếu, timeout toàn request và WebSocket phân mảnh hợp lệ trong giới hạn. Kiểm tra từ chối host/cổng ngoài phiên bằng địa chỉ mock trong bộ nhớ.
- [ ] Với nhánh TCP, nhận endpoint qua đối tượng phiên đã xác minh, dùng địa chỉ loopback dạng số và cổng của phiên. Dựng đường dẫn WebSocket từ phần đường dẫn CDP đã kiểm tra, bỏ quyền chọn host từ dữ liệu discovery. Không theo redirect hoặc phân giải hostname. Kiểm tra chủ sở hữu socket đã kết nối trước khi trao đổi dữ liệu. Xác minh lại khi reconnect hoặc thay phiên.
- [ ] Tách giới hạn phản hồi discovery khỏi giới hạn payload/theme. Mốc khởi điểm để đo là 1 MiB cho JSON discovery, 64 phiên đồng thời, thời hạn discovery 2,5 giây. Giới hạn header, số byte, tổng thời gian cả khi đọc hoặc ghi từng phần, và số lượng frame. Đặt giới hạn WebSocket/config theo dung lượng ảnh cũ hợp lệ sau khi đo. Giới hạn gửi phải đủ cho payload 12 preset. Dùng masking ngẫu nhiên theo hệ điều hành cho WebSocket TCP. Giới hạn queue mỗi cửa sổ bằng cách gộp thông báo reload và cập nhật config mới nhất.
- [ ] Nghiệm thu. Vẫn attach đủ nhiều cửa sổ thật, truyền được payload build mặc định, nhận ping và reconnect như cũ. Phản hồi lỗi hết hạn hoặc bị từ chối trong giới hạn đã đặt, daemon còn đáp ứng `status` và `stop`.

## 3. Xác minh target, frame và quyền ghi cấu hình

**Sửa tại.** `src/paths.rs`, `src/cdp.rs`, `src/daemon.rs`, `engine/core.js`. Phụ thuộc bước 0 và 2.

- [ ] Viết test từ fixture cho từng nhóm cửa sổ hợp lệ, trang phát triển HTTPS trên loopback, target không phải page, điều hướng khác origin, iframe và reconnect có target ID cũ. Kiểm tra các target bị từ chối không nhận payload, không nhận cấu hình và không phát sinh ghi đĩa.
- [ ] Dùng chung kiểu nội bộ `VerifiedSession` và `VerifiedTarget` cho daemon, `status`, `verify` và cleanup. So origin và đường dẫn theo hợp đồng đã ghi từ bản Antigravity thật. Liên kết target với tiến trình phiên đã xác minh thay vì dựa vào tên trang hoặc chuỗi con trong URL. Xử lý target ID như dữ liệu, kể cả UTF-8 và độ dài biên.
- [ ] Bỏ đăng ký payload có dữ liệu lên mọi document. Chỉ áp theo context của top frame hợp lệ sau khi DOM sẵn sàng, định danh context duy nhất khi CDP hỗ trợ hoặc dùng đối tượng gắn với đời tài liệu. Làm mới quyền khi context bị hủy hoặc điều hướng. Đưa cấu hình qua tham số CDP, giữ trong phạm vi engine. Giới hạn binding theo context, từ chối event sai context trước khi parse và ghi.
- [ ] Dùng world cô lập nếu vẫn chạy đủ DOM, localStorage, clipboard và Settings. Nếu API titlebar chỉ có trong world ứng dụng, giữ một lời gọi riêng với đối số hữu hạn trên top frame đã xác minh. Giữ debounce, hot reload, sync delta và inject đúng một lần trên mỗi document/revision. Kiểm tra lỗi trả về từ CDP trước khi ghi nhận attach/inject/cleanup thành công.
- [ ] Nghiệm thu. Hai cửa sổ cập nhật theme qua lại. Reload, restart ứng dụng và thay payload vẫn áp theme. Split browser và iframe không nhận cấu hình. Stop/uninstall trong lúc auto-rotate hoặc quota sync đang chạy dọn style, listener và timer, không có callback cũ dựng lại giao diện.

Tham chiếu vòng đời context. [CDP Runtime](https://github.com/ChromeDevTools/devtools-protocol/blob/master/json/js_protocol.json) · [CDP Page](https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/Page.pdl)

## 4. Xác thực theme, chỉnh cách render và tránh mất cấu hình

**Sửa tại.** `engine/core.js`, `src/builder.rs`, `src/config.rs`, `src/daemon.rs`, `references/theme-schema.md` và test config/UI. Có thể hoàn thành xác thực dữ liệu độc lập. Nối vào binding sau bước 3.

- [ ] Tạo fixture dùng chung cho cấu hình cũ hợp lệ, config thiếu trường, giá trị sai kiểu/ngoài phạm vi, URL ảnh từ nguồn được phép hoặc bị chặn, preset chứa ký tự đặc biệt, cache quota lỗi và file ảnh gần giới hạn. Kiểm tra render văn bản theo đúng ký tự, bảo toàn cấu hình khi import lỗi và đọc lại sau restart.
- [ ] Kiểm tra hợp đồng config ở hai biên JS và Rust. Giữ khóa đang dùng và chỉ chuẩn hóa biểu diễn cũ đã ghi nhận. Kiểm tra tên theme/preset và kiểu/giới hạn của slider, rotation và boolean. Đồng bộ patch ở mức trường. Nếu hai cửa sổ đổi hai trường khác nhau, giữ cả hai. Nếu đổi cùng một trường, thứ tự daemon xác nhận quyết định giá trị cuối. Chặn import/binding trước khi ghi localStorage hoặc disk khi dữ liệu sai.
- [ ] Thay nội suy dữ liệu tại modal/HUD bằng `textContent`, `dataset` và style property phù hợp. Kiểm tra cả avatar preview, màu, tên preset và quota đọc từ DOM/localStorage. Giữ ảnh local từ `themes/`, avatar hoặc wallpaper đã upload và SVG ornament trong ngữ cảnh ảnh. Giữ hỗ trợ ảnh HTTPS từ nguồn công khai đã được người dùng chấp thuận. Tải ảnh trong ngữ cảnh không mang cookie hoặc token Antigravity, giới hạn URL đích và dung lượng, rồi render từ nội dung ảnh đã kiểm tra. Giữ giá trị cũ trong bản sao nếu nguồn chưa được chấp thuận.
- [ ] Giới hạn dung lượng trước khi đọc ảnh, giới hạn số pixel trước giải mã đầy đủ, chuẩn hóa MIME và bỏ fallback lưu nguyên ảnh lỗi/quá cỡ. Giữ đồng thời các đường xử lý wallpaper, avatar alpha và WebP passthrough với bộ ảnh hợp lệ từ baseline. Với preset import, kiểm tra đường dẫn chuẩn hóa trong cây asset hoặc thư mục tin cậy do người dùng chọn rõ. Tệp bên ngoài phạm vi được chọn báo lỗi rõ ràng.
- [ ] Gộp read–merge–write theo một khóa cho mỗi đường dẫn config chuẩn hóa. Viết tệp tạm riêng cùng thư mục rồi thay thế nguyên tử. Khi quyền ghi bị từ chối, đĩa đầy hoặc thay thế thất bại, giữ tệp hợp lệ trước đó và báo lỗi. Dùng cùng nguyên tắc để cập nhật payload khi build/watch chạy chồng, chỉ báo hot reload sau khi xuất bản thành công.
- [ ] Nghiệm thu. Merge song song không mất thay đổi, lỗi ghi giữ nguyên JSON/payload cũ, và import → export → restart giữ theme, ảnh và cài đặt. Với hồ sơ có JSON hỏng từ trước, user thấy lỗi và có bản sao để phục hồi.

## 5. Cài, nâng cấp, gỡ và rollback trên ba hệ điều hành

**Sửa tại.** `src/installer.rs`, `src/main.rs`, `src/paths.rs`, `agy-theme.bat`, hai wrapper trong `scripts/`, `README.md`, `SKILL.md` và test installer. Phụ thuộc 0, 1, 3 và 4. Chia commit Windows và Unix để kiểm thử độc lập.

- [ ] Tách lập lịch khỏi việc mở Antigravity. Windows giữ Scheduled Task theo người dùng và Startup shortcut dự phòng. Launcher có theme là shortcut do project tạo, có tên rõ và dễ ghim. `--no-startup` chạy daemon detached, không tạo mục tự khởi động mới và báo rõ mục đã cài nếu có. Wrapper Unix vẫn giữ lệnh foreground riêng. Linux/macOS giữ service theo người dùng và cách mở phiên đã xác minh ở bước 0.
- [ ] Tạo manifest cài đặt ghi tài nguyên nào project sở hữu và trạng thái cần phục hồi. Kiểm tra checksum hoặc điều kiện nhận diện trước khi xóa/khôi phục. Chạy install hai lần không tạo bản sao. Nếu một phần đăng ký thất bại, dọn phần đã tạo trước khi báo lỗi hoặc dùng fallback. Không để cả Scheduler và Startup shortcut cùng hoạt động.
- [ ] Với shortcut đã bị bản cũ sửa mà thiếu manifest, dò và báo riêng. Chỉ hoàn nguyên sau khi người dùng xác nhận đúng shortcut và đúng cờ. Giữ các đối số hiện có. Với bản mới có manifest, uninstall chỉ hoàn nguyên tài nguyên của project, không ghi đè chỉnh sửa về sau. Giữ config và ảnh người dùng khi gỡ. Hướng dẫn đóng phiên debug nếu cần tắt cổng đang mở.
- [ ] Escape đối số theo định dạng plist/systemd/Windows, bao gồm đường dẫn có dấu, khoảng trắng và ký tự đặc biệt. Xác minh exit status và trạng thái service trước khi báo thành công. Với Linux/macOS, điều phối stop cùng service manager và cấu hình chỉ tự hồi phục sau lỗi để stop chủ động không tự bật lại. Giữ fallback khi không có user service manager. Cài theo quyền user thông thường. Xác minh thư mục binary và root được chọn cho auto-start thuộc tài khoản người dùng và có quyền ghi phù hợp. Giữ hot reload ở checkout tin cậy đã cấu hình. Dùng `cargo build --release --locked` trong các wrapper, xử lý menu số mà không nội suy chuỗi tùy ý vào cú pháp cmd. Giữ mã thoát của lệnh CLI.
- [ ] Nghiệm thu bằng fixture trước rồi dùng VM/tài khoản thử. Test cài sạch, nâng cấp từ bản cũ, install lặp, stop, lỗi giữa chừng, fallback, uninstall lặp, đường dẫn có dấu/khoảng trắng và lần đăng nhập tiếp theo. Hồ sơ Antigravity thường giữ shortcut và dữ liệu ban đầu. Sau gỡ thì daemon ngừng, theme được dọn và launcher/đăng ký của project biến mất.

## 6. Ma trận hồi quy trước phát hành

**Sửa tại.** `tests/integration_tests.rs`, các fixture/test tập trung theo nhóm và một CI matrix Windows/macOS/Linux nếu repo chưa có cách chạy tương đương. Phụ thuộc các bước trước. Mỗi bước chạy test tập trung với fixture rồi chạy suite đầy đủ trước khi chuyển tiếp.

| Nhóm | Điều phải chứng minh |
| --- | --- |
| Build và CLI | Build hai binary, 12 preset theo đúng thứ tự, giữ SVG/WebP, resize và alpha. `build` với đường dẫn tùy chọn và `themes` chạy độc lập. `status` và `verify` phân biệt đang chờ phiên, đang kết nối và xác minh thất bại. Wrapper và menu gọi đúng lệnh. |
| Daemon và cài đặt | Foreground, background, auto-start, chạy một phiên, install lại, fallback, stop và uninstall. Quay lại theme sau khi Antigravity đóng/mở, sau update launcher nếu upstream còn tương thích, và sau reload cùng tiến trình. |
| Theme Studio | Chọn wallpaper/bubble độc lập, cả 4 composer style, dim/blur, bật/tắt backdrop, avatar (upload/off/size/radius), reset, import/export và persist. Test ít nhất một preset tối, Kyoto Matcha Light, một preset CSS-only và hai nhóm Itachi/Kakashi. |
| Hành vi giao diện | Compact Sidebar, nút Studio ở titlebar/sidebar/Settings, titlebar overlay, split browser, scrollbar code/bảng/KaTeX. `verify` xác nhận đúng cửa sổ có theme và không có live backdrop blur trên shell/scroller. |
| Quota và xoay ảnh | Quota sidebar/titlebar/popover, sync thủ công, Models & Usage, lúc chưa có dữ liệu, cache và countdown. Next, Off/2/5/10/15/30 phút, ẩn/hiện, khóa máy-ngủ và khôi phục, ưu tiên wallpaper tùy chỉnh khi auto-rotate. |
| Đồng bộ và tài nguyên | Nhiều cửa sổ cập nhật đồng thời, ops lặp, hot reload khi sửa `core.js` và preset, lỗi build giữ payload cũ. So RAM idle, hai cửa sổ và thời gian apply với baseline cùng máy. Điều tra và ghi nhận mọi suy giảm lặp lại trước khi phát hành. |
| An toàn | Dừng đúng instance, từ chối endpoint/target/context sai, từ chối dữ liệu sai trước I/O, không sửa shortcut thường, gỡ sạch tài nguyên do project sở hữu, giữ ảnh và cấu hình qua lỗi và nâng cấp. |

- [ ] Chạy trên Windows/macOS/Linux bằng Rust đã chốt. `cargo build --release --locked`, `cargo test --locked --all-targets`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings`, `node --check` cho engine/payload và kiểm tra cú pháp wrapper. Xử lý 3 cảnh báo Clippy và định dạng trong commit riêng nếu cần. Đối chiếu lockfile với OSV và quét secret trên diff.
- [ ] Chạy UI hẹp bằng test browser trên fixture và UAT bằng Antigravity thật. Ghi OS, phiên bản Antigravity, cấu hình fixture và kết quả thực tế cho mỗi hàng ma trận. Test quota có dữ liệu dùng tài khoản thử. Test đụng service/shortcut, debug và account chạy trên môi trường thử tách biệt.
- [ ] Chỉ xác nhận hỗ trợ live cho nền tảng/phiên bản qua cả build, smoke test installer và ma trận tính năng. Nếu một bản Antigravity không cho cô lập và xác minh phiên, giữ trạng thái hỗ trợ là chưa xác minh và báo nguyên nhân. Nếu cần rollback, giữ config/ảnh và dùng build/theme offline hoặc launcher đã kiểm chứng. Không khôi phục kiểu bật CDP hàng loạt của bản cũ.

## Mốc bàn giao

1. Có fixture và quyết định transport kèm chứng cứ phiên thật trước khi chốt thay đổi launcher.
2. Qua kiểm thử vòng đời daemon và transport trước khi nối lại renderer.
3. Qua kiểm thử renderer, cấu hình và migration trước khi thử installer thật.
4. Tất cả phát hiện review có test hoặc bước UAT tương ứng. Ma trận cho biết nền tảng và bản Antigravity nào thực sự đã đạt.


## Kết quả triển khai ngày 30/11/2026

- Windows x64 qua build release, Rustfmt và Clippy strict. Cargo check với Rust 1.88 đạt. Bộ test gồm 28 test Rust, 8 test renderer và 7 kịch bản installer Windows mô phỏng. Linux x64 và macOS ARM64 qua cargo check.
- CLI bản release chạy được trong thư mục tạm, gồm lưu cấu hình phiên, cài phiên hiện tại với `--no-startup`, rebuild khi sửa engine, xem trạng thái và dừng lặp. Build payload giữ 12 preset.
- Chromium headless với hồ sơ tạm và trang fixture loopback qua kiểm tra giao thức CDP. Binding được đăng ký cho top frame, cấu hình bootstrap nằm trong phạm vi hàm, cập nhật gửi đúng trường thay đổi, và thao tác gỡ dọn style.
- Đường vận hành hiện tại chọn hồ sơ thử bằng `configure-session`. Khi origin UI đổi, ghi lại cấu hình origin. Launcher một chạm chưa được triển khai vì chưa kiểm chứng cách cô lập Antigravity 2.36 trên môi trường thử. Hồ sơ CDP dùng loopback TCP và chưa có bằng chứng cho nhánh pipe.
- Cài/gỡ, fallback và rollback có kiểm tra source hoặc fixture; nghiệm thu service thật, nâng cấp từ bản cũ, đăng nhập lại và toàn bộ UI trên Antigravity vẫn cần VM hoặc tài khoản thử riêng. Phần kiểm soát quyền thư mục tự khởi động và manifest đầy đủ cũng chưa hoàn tất.


## Bổ sung launcher và manifest

- Windows có `configure-launcher` và `launch-antigravity.bat`. Launcher xác nhận SID của tài khoản thử khác tài khoản cấu hình, từ chối gói có wrapper BetterGravity và dành riêng LocalAppData cho hồ sơ cùng trạng thái daemon.
- Origin UI được phát hiện lại trên Windows khi cổng đổi. CDP kiểm tra PID trình duyệt và xác minh socket UI thuộc language server đi kèm, là tiến trình con của phiên đã chọn. Thiết lập origin thủ công vẫn dùng được.
- Installer ghi `agy-installation.json` khi đăng ký tự khởi động. Fixture Windows kiểm tra đăng ký trùng, nhận diện thay đổi ngoài installer, fallback, phục hồi trạng thái cũ, lỗi ghi manifest và gỡ. Unix đối chiếu đường dẫn và nội dung service với manifest.
- 34 test Rust, 8 test renderer, fixture PowerShell, Clippy strict và build release Windows đều đạt. CLI release đã từ chối cấu hình thiếu hoặc dùng chính tài khoản đang cấu hình, rồi qua smoke test `install --no-startup`, build payload, status và stop trong thư mục tạm. Rust 1.88 và cargo check cho Linux x64/macOS ARM64 đạt.
- Chưa chạy Antigravity 2.36 thật hoặc đăng ký/gỡ dịch vụ native. Máy có gói 2.36 qua BetterGravity, Antigravity còn dùng dữ liệu ngoài thư mục Electron, và chưa có tài khoản hoặc VM dành riêng. Vì vậy cần nghiệm thu vòng đăng nhập lại, nâng cấp từ bản cũ và toàn bộ UI sau khi có môi trường thử.

## Kiểm thử trực tiếp Antigravity 2.36 trên Windows

- Sau khi gỡ BetterGravity, đã chạy Antigravity 2.36.0 đang cài bằng tài khoản Windows hiện tại với hồ sơ Electron tạm. Cổng CDP chỉ lắng nghe loopback và được đối chiếu với PID của tiến trình thử.
- Qua tám kiểm tra giao diện gồm mở Studio và hiển thị 12 preset, đổi preset/bubble/input, bật tắt wallpaper, tải ảnh wallpaper và avatar, Compact Sidebar và công tắc quota, xoay wallpaper, nhập JSON và lưu cấu hình, reload và tự áp lại theme. Sau khi mở lại Antigravity, daemon nhận cổng mới và áp lại preset đã lưu. `verify` ghi nhận 1/1 cửa sổ có theme và không có live blur.
- `uninstall --no-startup` đã dừng daemon, dọn giao diện đang mở và giữ cấu hình. Script Windows đã tạo, chạy và gỡ một Scheduled Task tạm với manifest XML hợp lệ. Task có sẵn giữ nguyên XML và vẫn chạy. Hồ sơ thử đã được dọn.
- Qua 35 test Rust, 8 test renderer, fixture installer Windows, Rustfmt và Clippy. Build release thành công trong target riêng vì tiến trình đang chạy giữ file daemon trong target mặc định.
- Chưa nghiệm thu luồng RunAs của launcher, quota từ tài khoản đã đăng nhập, hoặc việc tự khởi động qua một lần đăng nhập Windows thật.

## Launcher trên tài khoản Windows hiện tại

- `launch-antigravity.bat` đã mở Antigravity 2.36 từ vị trí cài mặc định và áp theme bằng tài khoản Windows hiện tại. Hồ sơ Electron vẫn dành riêng cho launcher. Phiên của launcher dùng chung daemon với task đăng nhập của checkout, đã xác minh PID và XML task trước và sau khi chạy.
- Trong phiên Antigravity đã đăng nhập, hai nhóm quota hiển thị ở sidebar, titlebar và popover. Các giá trị 5 giờ và tuần khớp trực tiếp với trang Models & Usage.
- Windows Task Scheduler đã tự chạy daemon theo bộ hẹn giờ của task thử có cả trigger `AtLogOn`. Task thử đã được dọn. Chưa lặp lại đăng xuất và đăng nhập Windows trong phiên làm việc hiện tại.
- Build launcher release, 36 test Rust, 8 test renderer, fixture Windows installer, Rustfmt và Clippy đều đạt.
