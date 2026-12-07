# Quy ước dự án BikeShare

## Phạm vi

- Xây dựng query engine phân tán cho dữ liệu BikeShare; không phát triển ứng dụng đặt xe hoặc CRUD quản trị xe.
- MVP nhận một câu `SELECT` trong phạm vi ghi tại `docs/api-contract.md`; không thực thi DDL/DML.
- Chỉ import dữ liệu Site cục bộ vào Oracle. `Global_Dataset` chỉ dùng đối chiếu.
- Không tự sinh hoặc sửa dữ liệu nguồn. CSV ZIP code rỗng phải trở thành SQL `NULL` và luôn được xử lý như chuỗi.

## Sở hữu module

- Phú sở hữu `backend/metadata`, `backend/query_engine` và API/trình điều phối truy vấn toàn cục.
- Tài sở hữu `backend/database`, `backend/network`, `backend/execution` và endpoint truy vấn cục bộ.
- Sang sở hữu `frontend`, `tests/integration` và `tests/benchmark`.
- Tôn trọng quyền sở hữu trên. Trao đổi trước khi sửa module người khác hoặc đổi cấu trúc phản hồi chung.

## Git

- Nhánh tích hợp: `dev`.
- Nhánh tính năng: `feature/query-engine`, `feature/database-network`, `feature/frontend-testing`.
- Tạo nhánh tính năng từ `dev`; cập nhật `dev` qua pull request sau khi thành viên liên quan review.
- Commit tập trung vào một task, dùng thông điệp ngắn có mã task, ví dụ `P02: add fragment metadata`.
- Không force-push lên nhánh dùng chung; không commit dữ liệu CSV/ZIP, build output, cache, mật khẩu hoặc file `.env`.

## Tính đúng và bảo mật

- Parser chỉ nhận cú pháp được hợp đồng công bố; validate tên bảng/cột trước khi lập kế hoạch.
- Dùng bind parameters cho literal; không ghép input người dùng trực tiếp vào SQL vật lý.
- Không prune Site/mảnh nếu chưa chứng minh được tính tương đương. Không prune Trip bằng `end_station_id`.
- Giữ nguyên ngữ nghĩa SQL của `AND`, `OR`, `NOT` và `NULL` qua mọi bước tối ưu.
- Không báo kết quả phân tán đầy đủ nếu một Site lỗi; trả lỗi có cấu trúc.
- Không commit thông tin xác thực hoặc địa chỉ VPN thật. Dùng `.env.example` làm mẫu cấu hình.
- Số đo benchmark phải đến từ lần chạy thật; dữ liệu mock chỉ dùng phát triển giao diện.

## Hợp đồng tích hợp

- Schema: `docs/data-schema.md`; API, JSON, cây và lỗi: `docs/api-contract.md`.
- Dùng `site_id` dạng số nguyên `1`, `2`, `3` trong API và metadata.
- Ngày/giờ trong JSON dùng chuỗi ISO 8601. Tên cột CSV được giữ nguyên trong schema Oracle.
- Thay đổi API hoặc schema phải cập nhật tài liệu và được cả ba thành viên xác nhận trước khi merge.
