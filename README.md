<p align="center">
  <img src="public/banner.svg" alt="Goose Film • Addon Stremio cho iPhone và Mac" width="100%">
</p>

<p align="center">
  <strong>Phim lẻ · Phim bộ · Hoạt hình 3D · Phụ đề Việt</strong><br>
  Addon Stremio tự lưu trữ, do <a href="https://github.com/khacdai24">@khacdai24</a> phát triển và duy trì.
</p>

<p align="center">
  <a href="#iphone">Xem trên iPhone</a> ·
  <a href="#nguon">Chọn nguồn</a> ·
  <a href="#local">Chạy thử</a> ·
  <a href="#vps">Cài VPS</a> ·
  <a href="#mac">Cài Mac</a> ·
  <a href="#help">Xử lý lỗi</a>
</p>

# Goose Film

Goose Film đưa các danh mục phim tiếng Việt vào Stremio. Bạn có thể tìm phim, chọn bản Vietsub hoặc thuyết minh, mở phụ đề rời nếu có và lọc một số quảng cáo chèn trong danh sách phát HLS.

**Muốn xem trên iPhone khi đã tắt máy tính?** Hãy cài liên kết HTTPS của bản VPS. VPS chạy độc lập, dùng được qua Wi-Fi và mạng di động nếu nhà cung cấp video cho phép. Bản Mac có thêm ảnh xem trước khi rê chuột trên thanh thời gian.

| Bản 2.1.0 | VPS qua HTTPS | Mac kết nối VPS | Chạy thử cục bộ |
|---|:---:|:---:|:---:|
| Danh mục, tìm kiếm và chọn thể loại | ✓ | ✓ | ✓ |
| Kiểm tra và lọc danh sách phát HLS | ✓ | ✓ | ✓ |
| Nguồn bổ sung và phụ đề Việt khi có | ✓ | ✓ | ✓ |
| Xem trên iPhone khi Mac tắt | ✓ | | |
| Lọc trực tiếp bằng trình duyệt trên điện thoại | ✓ | | |
| Ảnh xem trước khi tua trong Stremio Desktop | | ✓ | |

> [!IMPORTANT]
> Repo cung cấp mã nguồn để tự triển khai. Mỗi VPS có liên kết cài đặt riêng. Hãy giữ kín đường dẫn, mã QR và ảnh chụp có thanh địa chỉ. Ai có liên kết cũng có thể dùng máy chủ của bạn.

<a id="iphone"></a>
## 01 · Xem trên iPhone

### Đã có đường dẫn riêng hoặc QR

1. Quét QR bằng Camera rồi mở trang **Goose Film** trong Safari. Nếu bạn chỉ có đường dẫn kết thúc bằng `/manifest.json`, có thể dán thẳng vào Stremio ở bước 3.
2. Chọn **Phim lẻ**, **Phim bộ** và các thể loại yêu thích. Chọn **Phim bộ** sẽ thêm hàng **Hoạt hình 3D** khi nguồn mở rộng đang bật. Nhấn **Sao chép liên kết**. Nếu Safari từ chối quyền sao chép, giữ vào ô liên kết và chọn **Sao chép**.
3. Mở [Stremio Web](https://web.stremio.com/) từ màn hình chính. Đăng nhập, vào **Add-ons → Add Addon**, dán liên kết HTTPS rồi chọn **Install**. Tên lệnh có thể khác tùy ngôn ngữ và phiên bản Stremio.
4. Nếu đã cài bản VPS bằng cùng tài khoản trên máy tính, hãy kiểm tra **My Add-ons** trước. Khi giao diện chưa có nút thêm addon, cài qua Stremio Desktop trên cùng tài khoản rồi mở lại ứng dụng web.
5. Tìm một phim và chọn nguồn theo bảng bên dưới. Trên iPhone, nhấn nút phát nếu Safari chặn tự động phát. Nút toàn màn hình nằm trong thanh điều khiển video.

Để thêm lối tắt, mở Stremio Web trong Safari, chọn **Chia sẻ → Thêm vào Màn hình chính**. Khi đã có lối tắt, bạn có thể dùng lại ngay.

> [!TIP]
> Nếu đã cài cả hai bản, trên điện thoại hãy chọn **Goose Film** từ VPS. Địa chỉ `127.0.0.1` luôn trỏ đến chính thiết bị đang mở liên kết. iPhone sẽ không tìm thấy dịch vụ trên Mac qua địa chỉ đó.

<details>
<summary><strong>Xem giao diện chọn danh mục</strong></summary>

<p align="center">
  <img src="docs/configure.png" width="900" alt="Trang chọn danh mục Goose Film với Phim lẻ, Phim bộ, Hành động và Hài hước được chọn">
</p>

Mỗi lựa chọn tạo ra một đường dẫn cấu hình riêng. Sao chép liên kết mới và cài lại addon để áp dụng thay đổi cho trang chủ Stremio. Bạn có thể giữ đường dẫn mặc định để chỉ dùng các hàng chính.

</details>

<a id="nguon"></a>
## 02 · Chọn nguồn khi mở phim

| Nhãn hiển thị | Nên dùng khi nào |
|---|---|
| **Goose Film · Đã lọc** | Ưu tiên nếu có. Máy chủ hoặc Mac đã nhận diện và chỉnh danh sách phát. |
| **Goose Film · Bản từ iPhone** | Một phiên lọc trên thiết bị đã chuẩn bị danh sách phát cho nguồn này. Mở lại phim để dùng trong Stremio nếu ứng dụng hỗ trợ HLS. |
| **Goose Film · Lọc trên iPhone** | Chọn khi máy chủ không truy cập được video hoặc bạn muốn kiểm tra quảng cáo bằng mạng của điện thoại. Mở trình phát web qua liên kết ngoài. |
| **Goose Film · Phim4K**, **YanHH3D** và các nhà cung cấp khác | Thử nguồn khác khi gặp lỗi phát, thiếu tập hoặc muốn đổi âm thanh. Mức lọc phụ thuộc nhà cung cấp. |
| **Goose Film · Gốc** | Dùng khi các lựa chọn khác không phát được. Video có thể còn quảng cáo. |

**Nếu trình phát Safari mở ra**, chờ thông báo số cụm quảng cáo đã bỏ và số đoạn đã khôi phục rồi nhấn phát. Khi bộ lọc không có đủ dữ liệu, trang sẽ cho bạn thử lại hoặc tự chọn bản gốc. Một số phiên bản Stremio Web có thể ẩn liên kết ngoài. Tiến độ xem trong Safari có thể không đồng bộ về Stremio.

### Cách bộ lọc hoạt động

- Với video theo yêu cầu, bộ lọc đọc danh sách `.m3u8`, kiểm tra thứ tự, thời lượng và đường dẫn của các đoạn `.ts`. Chỉ cụm chèn khớp mẫu đã nhận diện mới bị bỏ.
- Với một số đoạn có banner `convertv7` hoặc `convertv9`, bộ lọc tìm bản gốc rồi so sánh thời điểm phát với các đoạn liền kề. Nếu không xác minh được cả cụm, bộ lọc giữ nguyên đoạn phim.
- Khi máy chủ bị CDN từ chối nhưng điện thoại truy cập được, trình duyệt có thể đọc danh sách phát và kiểm tra các mẫu dữ liệu trên mạng của điện thoại. Máy chủ nhận danh sách đã xử lý, kiểm tra đường dẫn và cấp liên kết HLS tạm thời.
- Phiên trình phát và bản đã chuẩn bị trên điện thoại tồn tại tối đa 6 giờ trong RAM. Chúng có thể mất sớm hơn nếu dịch vụ khởi động lại hoặc bộ nhớ đệm đầy. Mở lại nguồn để tạo phiên mới.

**Giới hạn** · Không có bảo đảm chặn mọi quảng cáo. Logo đã ghép vào hình, nội dung quảng bá quay trực tiếp trong phim, video có khóa mã hóa và một số danh sách phát nhiều luồng nằm ngoài phạm vi của bộ lọc này. Bộ lọc không chuyển mã video cho Safari.

### Kết quả thử nghiệm 2.1.0

| Mẫu thử | Cụm đã bỏ | Đoạn đã khôi phục | Số đoạn HLS sau xử lý |
|---|---:|---:|---:|
| Inception | 1 | 7 | 2.962 |
| Breaking Bad · Mùa 1, tập 1 | 1 | 7 | 1.162 |
| Project Hail Mary | 1 | 6 | 2.348 |

Luồng lọc trên thiết bị được thử bằng Chrome ở kích thước màn hình di động, với VPS thật qua HTTPS. AVFoundation trên macOS báo cả ba danh sách phát sẵn sàng phát. Chưa xác minh toàn bộ quá trình trên iPhone thật. Nguồn, phụ đề và nội dung quảng cáo có thể thay đổi theo thời điểm và khu vực.

<a id="local"></a>
## 03 · Chạy thử trên máy cá nhân

Cần **Node.js 22 trở lên**, npm và Git. Dùng một bản Node.js LTS đang được hỗ trợ.

```sh
git clone https://github.com/khacdai24/stremio-addon-goosefilm.git
cd stremio-addon-goosefilm
npm ci --omit=dev --ignore-scripts
npm test
npm start
```

| Mục đích | Địa chỉ mặc định |
|---|---|
| Chọn hàng phim | [Mở trang cấu hình](http://127.0.0.1:17000/configure) |
| Cài vào Stremio Desktop | `http://127.0.0.1:17000/manifest.json` |
| Xem trạng thái | [Mở health](http://127.0.0.1:17000/health) |

Nếu cổng đang có dịch vụ khác, dùng `PORT=17002 npm start` rồi đổi cổng trong các địa chỉ trên. Nhấn `Ctrl+C` để dừng phiên chạy thử. Máy chủ Node chỉ lắng nghe trên loopback.

<a id="vps"></a>
## 04 · Tự triển khai VPS cho iPhone

<details open>
<summary><strong>Linux, systemd, Nginx và HTTPS</strong></summary>

Ví dụ dùng Debian hoặc Ubuntu, với Git, OpenSSL, Nginx và Node.js 22+ đã cài. Cần một tên miền trỏ về VPS, chứng chỉ TLS hợp lệ và cổng 443 được phép ở cả tường lửa máy chủ lẫn nhà cung cấp. Không cần mở cổng Node ra Internet.

### 1. Cài ứng dụng

Thực hiện trên VPS mới. Tệp [goosefilm.service](deploy/goosefilm.service) dùng `/usr/bin/node`. Kiểm tra đường dẫn bằng `command -v node` và điều chỉnh `ExecStart` khi cần. Thư mục ứng dụng phải cho phép tài khoản dịch vụ đọc và đi vào.

```sh
node --version
command -v node
sudo git clone https://github.com/khacdai24/stremio-addon-goosefilm.git /opt/goosefilm
cd /opt/goosefilm
sudo npm ci --omit=dev --ignore-scripts
node --test test/*.test.js
sudo install -m 644 deploy/goosefilm.service /etc/systemd/system/goosefilm.service
```

### 2. Tạo địa chỉ riêng

Nhập tên miền thật, chỉ gồm tên máy chủ, ví dụ `film.example.org`. [Script tạo cấu hình](deploy/setup-env.sh) sinh 24 byte ngẫu nhiên, chuyển thành 48 ký tự hex và lưu vào `/etc/goosefilm.env` với quyền `600`. Chạy lại sẽ giữ cấu hình đã có.

```sh
printf 'Tên miền VPS của bạn > '
read -r DOMAIN
sudo sh deploy/setup-env.sh "$DOMAIN"
sudo systemctl daemon-reload
sudo systemctl enable --now goosefilm
sudo systemctl is-active goosefilm
```

### 3. Đưa Nginx ra HTTPS

Cấu hình mẫu dùng đường dẫn chứng chỉ mặc định của Let's Encrypt. Cấp chứng chỉ trước, đối chiếu đường dẫn thực tế và hợp nhất với cấu hình hiện tại nếu tên miền đã có máy chủ ảo. Dùng cùng cửa sổ terminal với bước trên.

```sh
sudo test -r "/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
sudo test -r "/etc/letsencrypt/live/$DOMAIN/privkey.pem"
sed "s/goose.example.org/$DOMAIN/g" deploy/nginx.conf | sudo tee /etc/nginx/conf.d/goosefilm.conf >/dev/null
sudo nginx -t && sudo systemctl reload nginx
```

[Mẫu Nginx](deploy/nginx.conf) giữ nguyên đường dẫn riêng khi chuyển yêu cầu tới Node. Nó cho phép POST cho bước chuẩn bị danh sách phát, giới hạn kích thước yêu cầu, tắt nhật ký truy cập của máy chủ ảo và giới hạn tần suất. Nếu thay cổng Node, cập nhật cả `proxy_pass`.

### 4. Lấy link cài đặt

Chỉ chạy trong cửa sổ riêng tư. Hai dòng sau lần lượt in trang cấu hình và địa chỉ cài trực tiếp. Không dán kết quả vào Issue, ảnh chụp hoặc nhật ký CI.

```sh
sudo awk -F= '$1=="PUBLIC_BASE_URL" {print $2 "/configure"; print $2 "/manifest.json"}' /etc/goosefilm.env
```

Mở trang cấu hình trong Safari và làm theo [hướng dẫn iPhone](#iphone). Để kiểm tra dịch vụ, đổi phần cuối `/manifest.json` thành `/health`, giữ nguyên đoạn mã phía trước. Đường dẫn gốc của tên miền có thể trả 404 theo thiết kế.

### 5. Cập nhật và khôi phục

Ghi lại mã commit hiện tại, sao lưu cấu hình và kiểm tra thay đổi trước khi nâng cấp. Các lệnh sau giả định thư mục cài đặt sạch, do root quản lý. Nên thực hiện ngoài giờ xem vì khởi động lại sẽ xóa phiên tạm.

```sh
cd /opt/goosefilm
sudo git rev-parse HEAD
sudo git status --short
sudo git pull --ff-only
sudo npm ci --omit=dev --ignore-scripts
node --test test/*.test.js && sudo systemctl restart goosefilm
sudo systemctl is-active goosefilm
```

Nếu bản mới gặp lỗi, dùng `sudo git switch --detach MA_COMMIT_CU` với mã đã ghi lại, cài lại gói theo lockfile và khởi động lại dịch vụ. Để trở về nhánh cập nhật, dùng `sudo git switch main`. Khi thay unit systemd, cài lại unit và chạy `sudo systemctl daemon-reload` trước khi khởi động lại.

</details>

<a id="mac"></a>
## 05 · Mac kết nối VPS

**Chạy nền** · Trên Mac mới, đặt tệp `Goose-Film-manifest.txt` bên cạnh thư mục dự án. Tệp chỉ chứa một dòng HTTPS kết thúc bằng `/manifest.json` của VPS, không dùng đường dẫn tùy chỉnh `/config/…` cho bước này.

```text
Thư mục riêng/
├── Goose-Film-manifest.txt
└── stremio-addon-goosefilm/
    ├── macos/
    │   └── Cai-lai.command
    └── package.json
```

Chạy `zsh macos/Cai-lai.command` từ thư mục dự án. Trình cài kiểm tra phiên bản Node, kiểm thử, sao chép ứng dụng vào `~/Library/Application Support/Goose-Film` và đăng ký LaunchAgent `local.goosefilm.mac`. Script sẽ dừng nếu đã có bản cài hoặc cổng 17000 đang bận. Dán địa chỉ manifest cục bộ ở [phần chạy thử](#local) vào Stremio Desktop.

| Tệp trong [macos/](macos/) | Tác dụng |
|---|---|
| `Bat.command` / `Tat.command` | Bật hoặc tắt chạy nền khi đăng nhập |
| `Bat-xem-truoc.command` / `Tat-xem-truoc.command` | Điều khiển ảnh xem trước trên Mac |
| `Bat-VietStream.command` / `Tat-VietStream.command` | Bật hoặc tắt nguồn mở rộng của bản Mac |

**Xem trước khi tua** cần Swift của Apple để biên dịch, FFmpeg và Stremio Desktop. Có thể dùng `xcode-select --install` để cài bộ công cụ dòng lệnh. Mở nguồn đã lọc rồi rê chuột trên thanh thời gian. Tính năng phụ thuộc vị trí cửa sổ và phiên bản giao diện Stremio. Phim vẫn phát được nếu thiếu thành phần xem trước.

**Khi VPS tạm ngắt**, bản Mac có thể truy vấn nguồn chính tại máy và thử lại kết nối VPS sau một khoảng nghỉ. Bản VPS không cần Mac hoạt động.

## 06 · Bên trong Goose Film

```mermaid
flowchart LR
    Phone["Stremio Web trên iPhone"] -->|HTTPS| VPS["Goose Film VPS"]
    Mac["Stremio Desktop"] --> Local["Goose Film trên Mac"]
    Local -->|Tra cứu| VPS
    Local -->|Dự phòng| API["API danh mục và nguồn"]
    VPS --> API
    Phone -->|Lọc trên iPhone| Safari["Trình phát Safari"]
    Safari -->|Danh sách đã xử lý| VPS
    Safari --> CDN["Máy chủ video"]
    Phone --> CDN
    Mac --> CDN
```

### Biến cấu hình

| Biến | Giá trị mặc định và cách dùng |
|---|---|
| `PUBLIC_BASE_URL` | Bỏ trống bằng cách không đặt biến khi chạy cục bộ. Trên VPS dùng `https://tên-miền/` kèm 48 ký tự hex thường, không có dấu gạch cuối. |
| `PORT` | `17000` trên máy cá nhân hoặc `17001` cho VPS. |
| `GOOSE_MANIFEST` | Đường dẫn tệp chứa liên kết manifest VPS cho chế độ kết hợp. Mặc định tìm `manifest.txt` tại thư mục ứng dụng. |
| `GOOSE_ADDON_ID` | Ghi đè mã addon khi cần duy trì tương thích với một bản cài cũ. Mỗi chế độ có định danh mặc định riêng. |
| `VIETSTREAM` | Đặt `0` để tắt nguồn bổ sung, phụ đề rời từ nguồn đó và hàng hoạt hình 3D. |

### Các mô-đun chính

| Tệp | Chức năng |
|---|---|
| [index.js](index.js) · [protocol.js](protocol.js) | Manifest, cấu hình theo danh mục và các tài nguyên Stremio |
| [library.js](library.js) | Truy vấn PhimAPI, tách phim lẻ và phim bộ, ghép tập, tra cứu IMDb và TMDB |
| [combined.js](combined.js) · [sources.js](sources.js) | Tổng hợp nguồn, phụ đề Việt, dự phòng cùng loại âm thanh và nạp trước thông tin tập tiếp theo khi xác định được |
| [hls.js](hls.js) · [filter.js](public/filter.js) · [verify-video.js](verify-video.js) | Phân tích HLS và kiểm tra thời điểm phát của đoạn thay thế |
| [mobile.js](mobile.js) · [watch.js](public/watch.js) | Phiên Safari, phụ đề và kiểm tra danh sách phát do thiết bị gửi về |
| [bridge.js](bridge.js) · [preview.js](preview.js) · [Preview.swift](Preview.swift) | Kết nối VPS và ảnh xem trước trên Mac |

Các mã `kkphim:`, `kk2:` và một số mã danh mục cũ được giữ để Stremio tiếp tục đọc thư viện đã lưu. Nguồn bổ sung có thể nhận mã `kitsu:`. Khả năng trả đúng phim và tập phụ thuộc dữ liệu nhà cung cấp.

### Kiểm thử

```sh
npm ci --omit=dev --ignore-scripts
npm test
npm audit --omit=dev
```

Bộ kiểm thử 2.1.0 gồm 38 trường hợp cho giao thức, danh mục, chọn tập, xử lý HLS, nguồn dự phòng, phiên di động và ảnh xem trước. Các bài kiểm thử dùng dữ liệu mẫu. Khi kiểm tra trên thiết bị, thử riêng một phim lẻ, một phim bộ và một nguồn có phụ đề.

<a id="help"></a>
## 07 · Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
|---|---|
| Vẫn hiện tên cũ hoặc thiếu hàng mới | Đóng và mở lại Stremio. Nếu manifest đã cập nhật nhưng Stremio còn giữ bản cũ, lưu liên kết rồi gỡ và cài lại đúng addon đó. |
| iPhone chỉ thấy nguồn của Mac | Kiểm tra bản đã cài có dùng HTTPS của VPS và đang đăng nhập đúng tài khoản. |
| Safari báo không mở được phiên | Quay lại trang phim, làm mới danh sách nguồn rồi chọn lại. Phiên có thể đã hết hạn. |
| Có hình nhưng thiếu phụ đề | Mở menu phụ đề và chọn tiếng Việt. Một số nguồn không có phụ đề rời, hoặc phụ đề lệch thời gian giữa các bản dựng. |
| Nguồn gốc còn quảng cáo | Chọn **Đã lọc** hoặc **Lọc trên iPhone**. Nếu không xác minh được đoạn thay thế, thử nguồn khác. |
| Đứng hình hoặc không có âm thanh | Thử bản Vietsub hoặc thuyết minh khác. Safari có thể không hỗ trợ codec của nguồn đang chọn. |
| Danh mục trả 404 hoặc 502 | Kiểm tra mã riêng, chứng chỉ, cổng chuyển tiếp, `sudo nginx -t` và `sudo systemctl is-active goosefilm`. |
| Lọc trên iPhone bị lỗi khi gửi danh sách | Kiểm tra POST cùng nguồn, giới hạn dung lượng và quy tắc của reverse proxy. Đọc `/health` để xem số phiên đã chuẩn bị. |

## 08 · Quyền riêng tư và ghi công

- Liên kết cài đặt là thông tin truy cập. Stremio có thể đồng bộ đường dẫn qua tài khoản của bạn. Nếu bị lộ, tạo mã mới bằng `openssl rand -hex 24`, sửa `PUBLIC_BASE_URL` trong `/etc/goosefilm.env`, khởi động lại dịch vụ, cập nhật tệp kết nối Mac và cài lại addon trên thiết bị.
- Truy vấn phim, mã phim và thông tin tập có thể được gửi tới các API bên ngoài. Máy chủ video có thể nhận địa chỉ IP của thiết bị. Goose Film không kèm kho phim. Chỉ sử dụng nguồn mà bạn có quyền truy cập và tuân thủ điều khoản của nhà cung cấp.
- [Stremio](https://www.stremio.com/) cung cấp nền tảng và [giao thức addon](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md). [PhimAPI](https://phimapi.com/) và Cinemeta cung cấp dữ liệu phục vụ tra cứu.
- [KKPhim của HoangAnh662](https://github.com/HoangAnh662/KKPhim) là dự án tham khảo về trải nghiệm addon Việt và quy ước định danh cũ. [VietStream AdClean](https://github.com/acb9x/vietstream-adclean) là dịch vụ nguồn mở rộng tùy chọn. Tên các nguồn được giữ để người xem xác định bản phát.
- Goose Film là dự án độc lập. Thương hiệu, mã của bên thứ ba, nội dung phim, hình ảnh và phụ đề thuộc các chủ sở hữu tương ứng.

---

<p align="center"><strong>Goose Film</strong> · © 2026 <a href="https://github.com/khacdai24">khacdai24</a> · Xem <a href="NOTICE.md">phạm vi bản quyền</a></p>
