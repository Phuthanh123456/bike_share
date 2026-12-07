# Bàn giao Giai đoạn 1

## Đã chuẩn bị trong repo

- Khởi tạo repo từ trạng thái rỗng; commit nền `P01: establish project contracts and skeleton`.
- Tạo và đẩy `main`, `dev`, `feature/query-engine`, `feature/database-network` và `feature/frontend-testing` lên GitHub.
- Thêm README, quy ước dự án, `.gitignore`, `.env.example`, cấu trúc thư mục, schema/fragment và hợp đồng API/JSON.
- Tách dataset thành ba gói cục bộ trong `data/`, mỗi gói chứa đúng năm CSV của một Site và README. Các gói bị `.gitignore` loại khỏi Git.

## Kiểm tra trên máy Site 3

Python, Git, Node.js và npm có sẵn. Dịch vụ Oracle và listener đang chạy; PDB `ORCLPDB` đang ở trạng thái `MOUNTED`, chưa mở để kết nối. Radmin VPN service và adapter đang hoạt động. Cổng 8000 hiện do một tiến trình Python chiếm dụng; cần xác định tiến trình đó trước khi chạy backend trên cổng này.

Địa chỉ VPN được ghi trong ghi chú readiness cục bộ dưới `data/`, không commit lên repo. Mỗi máy cần tự điền peer URLs vào `.env` sau khi nhóm trao đổi IP/port qua kênh riêng.

## Việc nhóm cần chốt trước khi tách code

- Tài và Sang clone repo trên máy của họ, kiểm tra Python/Git/Oracle/VPN; Sang xác nhận Node.js.
- Tài và Sang gửi kết quả kiểm tra Site 1 và Site 2, gồm IP/port VPN qua kênh riêng.
- Cả ba xác nhận hợp đồng API/schema, nhất là phạm vi MVP chỉ có một bảng logic trong `FROM`.
- Đã gửi lời mời collaborator cho Tài (`@Tantai152`) và Sang (`@LingSeanCoder`); cả hai đang chờ xác nhận lời mời trên GitHub.

Repo không chứa mật khẩu, file `.env` thật, địa chỉ VPN hoặc dữ liệu CSV.
