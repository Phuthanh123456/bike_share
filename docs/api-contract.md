# Hợp đồng API và truy vấn

## Quy ước chung

- Backend cùng chạy trên ba Site; `site_id` là số nguyên `1`, `2`, `3`.
- JSON dùng UTF-8. Ngày và thời gian trả về dạng ISO 8601; giữ `NULL` của database thành JSON `null`.
- Lỗi dùng cùng một cấu trúc JSON: `{"error":{"code":"...","message":"...","details":{}}}`. `details` có thể bỏ nếu không cần; không trả mật khẩu, DSN hoặc stack trace.
- Một truy vấn phân tán bị lỗi tại bất kỳ Site bắt buộc nào phải thất bại toàn bộ, không trả kết quả thiếu như thể thành công.
- Chi tiết cây, API, lỗi và metric bên dưới là hợp đồng tích hợp Giai đoạn 1; cả ba thành viên cần xác nhận trước khi triển khai.

## Phạm vi SQL MVP

Đề xuất cú pháp đầu vào: một câu `SELECT` trên một bảng logic toàn cục (`STATION`, `TRIP`, `STATUS`, `STATION_CATALOG`), chọn `*` hoặc danh sách cột, có thể có `WHERE`. WHERE nhận phép so sánh `=`, `!=`, `<>`, `<`, `<=`, `>` và `>=`, kết hợp bằng `AND`, `OR`, `NOT` và ngoặc. Chỉ chấp nhận một statement; từ chối DDL/DML và cú pháp chưa công bố.

Không cho client truy vấn bảng mảnh trực tiếp qua API toàn cục. JOIN `TRIP_iA`/`TRIP_iB` là thao tác vật lý do planner tạo tại Site. Parser và optimizer phải giữ nguyên ngữ nghĩa `OR`, `NOT`, ba giá trị `NULL`; không biến điều kiện thành tương đương sai. Dùng bind parameters cho literal.

## Endpoint

| Method | Path | Chủ sở hữu | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/health` | Tài | Liveness của backend |
| `GET` | `/db/health` | Tài | Trạng thái kết nối Oracle cục bộ |
| `GET` | `/sites` | Tài | Trạng thái các Site và peer |
| `POST` | `/local-query` | Tài | Chạy SELECT vật lý đã validate trên Oracle cục bộ |
| `GET` | `/schema` | Phú | Metadata bảng logic, cột và khóa |
| `GET` | `/fragments` | Phú | Metadata mảnh, điều kiện phân mảnh và Site |
| `POST` | `/explain` | Phú | Parse, phân rã, định vị và trả các cây/kế hoạch, không chạy SQL |
| `POST` | `/query` | Phú + Tài | Lập kế hoạch, gọi Site executor, hợp nhất và đo kết quả |
| `POST` | `/benchmark` | Phú + Tài | Chạy/so sánh baseline và optimized trên cùng SQL |

Health and metadata response examples:

```json
{"status":"ok","site_id":3}
```

`GET /db/health` returns `{ "site_id": 3, "status": "ok" }` or `status: "unavailable"`. `GET /sites` returns `{ "sites": [{ "site_id": 1, "status": "ok" }] }`; each Site entry may include a display name and `api_url` for the VPN peer. `/schema` returns `{ "tables": [{ "name": "STATION", "columns": [{ "name": "station_id", "type": "NUMBER" }], "primary_key": ["station_id"], "foreign_keys": [] }] }`. `/fragments` returns `{ "fragments": [{ "global_table": "STATION", "fragment_id": "STATION_1", "site_id": 1, "predicate": "city = 'San Francisco'" }] }`; vertical Trip reconstruction is described in `docs/data-schema.md`.

Global query request:

```json
{"sql":"SELECT city FROM STATION WHERE city = 'San Jose'"}
```

Local executor request và response:

```json
{"sql":"SELECT city FROM STATION_2 WHERE city = :p0","params":{"p0":"San Jose"}}
```

```json
{"columns":["CITY"],"rows":[{"CITY":"San Jose"}],"row_count":1}
```

`params` là object bind values theo tên placeholder; giá trị ngày được serialize dạng ISO 8601. `rows` là danh sách object theo tên cột trả về; `row_count` bằng độ dài `rows`.

## Cấu trúc cây và response truy vấn

Mỗi node cây tuân theo:

```json
{"id":"n1","operator":"select","label":"city = 'San Jose'","children":[],"site_id":null}
```

`children` luôn là mảng; `site_id` là số nguyên hoặc `null` nếu node chưa gắn Site. Phản hồi `/explain`, `/query` và `/benchmark` dùng chung các trường:

```json
{
  "initial_tree": {},
  "initial_optimized_tree": {},
  "localized_tree": {},
  "optimized_tree": {},
  "execution_plan": {
    "baseline": {"steps": []},
    "optimized": {"steps": []}
  },
  "columns": [],
  "rows": [],
  "row_count": 0,
  "sites_accessed": [],
  "fragments_accessed": [],
  "metrics": {
    "execution_time_ms": null,
    "network_bytes": null,
    "remote_requests": null
  }
}
```

`/explain` không thực thi: `rows` rỗng, `row_count` bằng 0 và các metric bằng `null`; planner có thể xác định `columns`, Site và mảnh dự kiến. `/query` điền kết quả và metric của plan optimized. `/benchmark` điền kết quả optimized vào các trường chung, đồng thời trả `benchmark: {"baseline":{"execution_time_ms":0,"network_bytes":0,"remote_requests":0,"row_count":0},"optimized":{"execution_time_ms":0,"network_bytes":0,"remote_requests":0,"row_count":0},"results_equal":true}`. `execution_plan` chứa cả hai plan. Các con số `0` trong cấu trúc trên chỉ minh họa kiểu dữ liệu.

`sites_accessed` là danh sách ID Site thực sự được gọi; `fragments_accessed` là danh sách `{site_id, fragment_id}`. Site/mảnh bị prune không xuất hiện trong hai danh sách này và cần được đánh dấu trên optimized tree.

## Đo lường

- Baseline đọc các mảnh ứng viên đầy đủ, sau đó lọc/chiếu tại coordinator.
- Optimized đẩy điều kiện và chiếu xuống Site, đồng thời prune Site/mảnh chỉ khi chứng minh được.
- `execution_time_ms` là thời gian end-to-end; `remote_requests` đếm HTTP request từ Site điều phối sang peer.
- `network_bytes` là tổng byte JSON request và response thực tế qua peer, không tính local executor.
- Baseline và optimized dùng cùng cách đo và phải trả cùng đa tập kết quả.

## Lỗi HTTP

| HTTP | `error.code` gợi ý | Trường hợp |
| ---: | --- | --- |
| 400 | `INVALID_SQL` | SQL sai cú pháp hoặc nhiều statement |
| 422 | `UNSUPPORTED_SQL` | SQL hợp lệ nhưng ngoài phạm vi MVP |
| 422 | `UNKNOWN_TABLE` / `UNKNOWN_COLUMN` | Tên bảng hoặc cột không có trong schema |
| 503 | `SITE_UNAVAILABLE` | Site bắt buộc không phản hồi; truy vấn không trả kết quả một phần |
| 500 | `QUERY_EXECUTION_FAILED` | Lỗi thực thi không phân loại được |
