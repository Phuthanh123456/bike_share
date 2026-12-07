# Query engine Giai đoạn 2

Cài thư viện qua `python -m pip install -r requirements-query-engine.txt`. Chạy `python -m uvicorn backend.main:app --port 8001` để xem API tại `/docs`. `/schema`, `/fragments` và `/explain` chạy độc lập. Có thể đặt `STATION_CATALOG_CSV=data/Site_3/station_catalog.csv` trong `.env` để planner định vị theo ID trạm. Chỉ cấu hình bản Catalog đồng bộ với các Site. Khi thiếu Catalog hoặc ID, planner giữ các Site có thể liên quan.

## Tích hợp executor

Tạo app qua `create_app(site_executor=executor)` hoặc gán `app.state.site_executor` khi lắp ráp backend. Executor bất đồng bộ nhận `(site_id, sql, params)` và trả `columns`, `rows` (mảng object), `row_count`. Với bước remote, trả thêm `network_bytes` (byte JSON request và response thực đo) và `remote_requests` (số HTTP request thực tế). Với bước local, engine bỏ qua hai trường này. Báo peer mất kết nối bằng `ConnectionError` hoặc `TimeoutError`. Mỗi bước plan chứa `site_id`, `fragments`, `sql`, `params`. Engine hợp nhất và lọc/chiếu baseline ở coordinator.

Executor trả các giá trị vô hướng theo hợp đồng JSON và chuẩn hóa DATE/TIMESTAMP thành ISO 8601. Các Site cần dùng so sánh chuỗi nhị phân của Oracle (BINARY). SQL MVP hỗ trợ so sánh cùng nhóm kiểu dữ liệu và `IS [NOT] NULL`. So sánh ngày với chuỗi dựa trên chuyển kiểu ngầm được loại để hai kế hoạch có cùng ngữ nghĩa.

Chạy unit test bằng `python -m unittest discover -s tests/unit -v`. Test benchmark dùng executor mock chạy truy vấn trên SQLite để kiểm tra JOIN, NULL, đa tập và cộng dồn số đo mẫu. Số đo từ Oracle/VPN cần executor thật của Tài.

## Kết nối Oracle và VPN

Backend dùng chung Oracle pool cho mỗi tiến trình, mặc định 2–10 kết nối và tăng từng kết nối. Mỗi truy vấn mượn một kết nối riêng trong pool. Peer HTTP có timeout đọc mặc định 12 giây và timeout kết nối tối đa 3 giây. Khi mở kết nối thất bại, client chờ 250 ms và thử lại một lần. Khi peer đã nhận request hoặc trả lỗi HTTP, client trả lỗi của lần gọi đó. Dashboard chờ tối đa 75 giây cho POST theo mặc định để các bước benchmark có thời gian hoàn tất.

Nếu `.env` cũ đã khai báo các giá trị, cập nhật `ORACLE_POOL_MIN=2`, `ORACLE_POOL_MAX=10` và `PEER_TIMEOUT_SECONDS=12`, rồi khởi động lại backend trên từng Site. Log loại lỗi kết nối hoặc timeout theo Site giúp phân biệt lần thử sau khi VPN chập chờn.
