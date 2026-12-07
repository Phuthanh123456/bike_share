# BikeShare Distributed Query Engine

Đồ án xây dựng dịch vụ truy vấn phân tán trên dữ liệu SF Bay Area Bike Share. Người dùng gửi SQL theo tên bảng toàn cục tới bất kỳ Site nào; query engine phân tích truy vấn, định vị các mảnh cần đọc, gửi SQL vật lý tới Oracle tại các Site và hợp nhất kết quả.

Đây là dịch vụ xử lý truy vấn, không phải ứng dụng đặt thuê xe hoặc CRUD quản lý xe. Repo hiện chứa bộ khung và hợp đồng tích hợp của Giai đoạn 1; các service chưa được triển khai.

## Kiến trúc và Site

Ba máy chạy cùng backend theo mô hình P2P, mỗi máy có Oracle cục bộ và cấu hình `SITE_ID` riêng. Không có coordinator cố định. Site 1 thuộc Tài, Site 2 thuộc Sang, Site 3 thuộc Phú.

| Site | Người phụ trách | Phân mảnh Station |
| --- | --- | --- |
| 1 | Tài | San Francisco |
| 2 | Sang | San Jose |
| 3 | Phú | Mountain View, Palo Alto, Redwood City |

Mỗi Site lưu `STATION_i`, `TRIP_iA`, `TRIP_iB`, `STATUS_i` và bản sao đầy đủ `STATION_CATALOG`. Bảng toàn cục `TRIP` được tái thiết bằng JOIN `TRIP_iA` với `TRIP_iB` theo `trip_id` tại từng Site, sau đó `UNION ALL` kết quả các Site. Phân mảnh và schema chi tiết nằm trong [docs/data-schema.md](docs/data-schema.md).

## Phạm vi SQL MVP

Hợp đồng Giai đoạn 1 đề xuất hỗ trợ một câu `SELECT` trên một bảng logic toàn cục, danh sách cột hoặc `*`, và `WHERE` với phép so sánh, `AND` / `OR` / `NOT` cùng dấu ngoặc. Parser phải giữ nguyên ngữ nghĩa `OR`, `NOT` và `NULL`. Từ chối DDL, DML và cú pháp ngoài phạm vi. JOIN nội bộ A/B của `TRIP` do hệ thống tạo; người dùng không phải truy vấn các bảng vật lý.

Phạm vi một bảng logic trong `FROM` là quyết định MVP ban đầu để các module có thể tích hợp nhất quán; cần cả nhóm xác nhận trước khi bắt đầu code riêng. Chi tiết nằm trong [docs/api-contract.md](docs/api-contract.md).

## Bắt đầu cấu hình

1. Tạo môi trường Python và Node.js theo phiên bản nhóm đã thống nhất.
2. Sao chép `.env.example` thành `.env`, nhập cấu hình Site cục bộ và thông tin Oracle/VPN. Không commit `.env` hoặc mật khẩu.
3. Lưu CSV cục bộ trong `data/` theo đúng thư mục Site. Không commit dataset vào repo.
4. Xem [project_rules.md](project_rules.md), [docs/data-schema.md](docs/data-schema.md) và [docs/api-contract.md](docs/api-contract.md) trước khi triển khai module.

Lệnh chạy backend sẽ được bổ sung sau khi hoàn thành module API ở Giai đoạn 2.

## Quyền sở hữu module

- **Phú — `feature/query-engine`:** metadata, parser, query decomposition, localization, pruning, global API và tích hợp executor.
- **Tài — `feature/database-network`:** DDL/import, Oracle connector, local API, P2P network và distributed executor.
- **Sang — `feature/frontend-testing`:** frontend, test tích hợp và benchmark.

API, cây truy vấn, schema và quy ước lỗi được mô tả trong `docs/`. Thay đổi hợp đồng cần được ba thành viên đồng thuận trước khi cập nhật triển khai.

## Cấu trúc repo

```text
backend/                 Backend FastAPI và các package theo module
  api/                   Endpoint toàn cục và endpoint cục bộ
  database/              Oracle connector (Tài)
  execution/             Local/distributed executor (Tài, Phú tích hợp)
  metadata/              Schema và thông tin phân mảnh (Phú)
  network/               P2P HTTP client/server (Tài)
  query_engine/          Parser, cây và tối ưu truy vấn (Phú)
frontend/                React/Vite dashboard (Sang)
docs/                    Hợp đồng, schema và hướng dẫn nhóm
scripts/                 Script DDL/import và tiện ích
tests/                   Unit, integration và benchmark
data/                    CSV cục bộ, không đưa lên Git
```
