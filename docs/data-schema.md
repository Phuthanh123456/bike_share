# Schema và phân mảnh dữ liệu

## Quy ước toàn cục

Các bảng logic là `STATION`, `TRIP`, `STATUS` và `STATION_CATALOG`. Mỗi Site chỉ nạp năm CSV trong thư mục Site của mình. Bảng vật lý có hậu tố Site; `STATION_CATALOG` được sao chép đầy đủ tới cả ba Site. Tên cột dưới đây giữ nguyên header CSV thực tế.

| Bảng logic | Site 1 | Site 2 | Site 3 | Quy tắc |
| --- | --- | --- | --- | --- |
| `STATION` | `STATION_1` | `STATION_2` | `STATION_3` | Mảnh ngang nguyên thủy theo `city`: San Francisco / San Jose / Mountain View, Palo Alto, Redwood City |
| `TRIP` | `TRIP_1A` + `TRIP_1B` | `TRIP_2A` + `TRIP_2B` | `TRIP_3A` + `TRIP_3B` | Mảnh ngang dẫn xuất theo `start_station_id`, rồi mảnh dọc A/B; tái thiết bằng JOIN cùng Site trên `trip_id` rồi `UNION ALL` giữa Site |
| `STATUS` | `STATUS_1` | `STATUS_2` | `STATUS_3` | Mảnh ngang dẫn xuất theo `station_id`; dữ liệu hiện tại chỉ có một trạm mỗi Site |
| `STATION_CATALOG` | `STATION_CATALOG` | `STATION_CATALOG` | `STATION_CATALOG` | Bản sao đầy đủ với `(station_id, city)` |

Site 1 phụ trách San Francisco, Site 2 San Jose, Site 3 Mountain View, Palo Alto và Redwood City. Không dùng `end_station_id` để loại Site của Trip: nó không xác định Site sở hữu dòng Trip.

## Header và khóa

| Bảng vật lý | Cột theo đúng thứ tự CSV | Khóa và quan hệ |
| --- | --- | --- |
| `STATION_i` | `station_id, station_name, latitude, longitude, dock_count, city, installation_date` | PK `station_id` |
| `TRIP_iA` | `trip_id, duration, start_date, start_station_id, start_station_name, end_date, end_station_id, end_station_name` | PK `trip_id`; FK `start_station_id` → `STATION_i.station_id`; FK `end_station_id` → `STATION_CATALOG.station_id` |
| `TRIP_iB` | `trip_id, bike_id, subscription_type, zip_code` | PK `trip_id`; FK `trip_id` → `TRIP_iA.trip_id`; tập `trip_id` phải bằng tập ở mảnh A |
| `STATUS_i` | `station_id, bikes_available, docks_available, recorded_at` | PK ghép `(station_id, recorded_at)`; FK `station_id` → `STATION_i.station_id` |
| `STATION_CATALOG` | `station_id, city` | PK `station_id`; dữ liệu đồng nhất giữa ba bản sao |

`i` là `1`, `2` hoặc `3`; `A` và `B` viết hoa trong tên bảng Oracle. `TRIP` logic được dựng từ A JOIN B theo `trip_id` tại từng Site trước khi nối kết quả các Site bằng `UNION ALL`.

## Kiểu dữ liệu Oracle đề xuất

Header CSV là hợp đồng tên cột; nhóm giữ nguyên các tên này. Kiểu Oracle MVP:

- ID, thời lượng, số lượng, vĩ độ/kinh độ: `NUMBER` với precision/scale phù hợp dữ liệu.
- Tên, city, subscription type và ZIP code: `VARCHAR2`; ZIP code là chuỗi để giữ số 0 đầu.
- `installation_date`: `DATE`; `start_date`, `end_date`, `recorded_at`: `TIMESTAMP`.
- Giá trị ZIP code rỗng được import thành SQL `NULL`.

Định dạng đọc CSV theo README dataset: Station `YYYY-MM-DD`; Trip `YYYY-MM-DD HH24:MI:SS`; Status `YYYY/MM/DD HH24:MI:SS`.

## Số dòng dataset đã chốt

| Site | Station | Trip A | Trip B | Status | Catalog |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 35 | 10,000 | 10,000 | 10,000 | 70 |
| 2 | 16 | 10,000 | 10,000 | 10,000 | 70 |
| 3 | 19 | 10,000 | 10,000 | 10,000 | 70 |

Status được lấy mẫu đầu file nên không đại diện lịch sử hoặc mọi trạm. Dataset README báo kiểm tra khóa, FK, phân mảnh và tái thiết đạt; Oracle và P2P chưa được kiểm thử.
