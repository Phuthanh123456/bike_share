# Nghiệm thu query engine Giai đoạn 5

Bản sửa planner `fe5b206` được chạy trên Site 3. Khi lọc `STATION.city` bằng `!=`, `<>` hoặc phủ định trực tiếp một phép so sánh bằng, planner giữ Site nếu còn ít nhất một thành phố có thể thỏa điều kiện. Site 3 có ba thành phố nên vẫn được giữ khi chỉ loại Mountain View. So sánh với NULL không cho kết quả TRUE. Planner giữ cách suy luận thận trọng đối với phủ định phức hợp và không định vị Trip theo trạm kết thúc.

## Kết quả trên Oracle và Radmin VPN

- Unit test đạt 47/47. Integration qua Site 3 đạt 13/13.
- Benchmark qua Site 3 báo cả ba truy vấn đạt. Ca San Jose giảm từ hai request peer xuống một và từ 9,7 KB xuống 454 B. Ca ngoài San Francisco giảm từ hai request peer xuống một và từ 9,7 KB xuống 465 B. Node báo lỗi libuv khi thoát sau khi đã in kết quả benchmark.
- Lần lượt dùng Site 1, 2 và 3 làm coordinator đều trả 70 trạm, mỗi lần gọi hai peer. Kết quả ID trạm khớp đa tập với CSV toàn cục. Phiên bản Git đang chạy trên Site 1 và Site 2 chưa được xác minh trong lần thử này.

| Truy vấn qua Site 3 | Dòng khớp với Global_Dataset | Mảnh đã đọc |
| --- | ---: | --- |
| Trip chỉ cột A | 30.000 | A tại ba Site |
| Trip chỉ cột B | 30.000 | B tại ba Site |
| Trip chọn cột thuộc cả A và B | 30.000 | A và B tại ba Site |
| Trip lọc `start_station_id = 22` | 533 | A tại Site 3 |
| Trip lọc `end_station_id = 22` | 456 | A tại cả ba Site |
| Status chiếu ID và số xe/bến | 30.000 | Status tại ba Site |

Đối chiếu theo đa tập giá trị của các cột được chọn, giữ nguyên số lần xuất hiện của mỗi dòng. Các ca trên được chạy qua API thật. Log gốc trên máy Phú nằm trong `data/phase5-integration.log`, `data/phase5-benchmark.log` và `data/phase5-oracle.log`.

Khi đối chiếu toàn bộ cột với CSV gốc, trạm 38 có sai lệch dưới một phần triệu độ do Oracle lưu tọa độ theo kiểu `NUMBER(10,6)`. Giữ nguyên dữ liệu đã nạp. Truy vấn toàn cục và cục bộ dùng cùng giá trị lưu trong Oracle, và benchmark xác nhận baseline với optimized trả cùng đa tập kết quả.
