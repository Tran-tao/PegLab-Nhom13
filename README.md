# PegLab
Mô hình hóa sự mất neo giá và hiệu ứng rút tiền hàng loạt đối với stablecoin thuật toán dưới cú sốc thanh khoản.

## Mở ứng dụng
Giải nén ZIP rồi mở `PegLab_Demo.html` trong trình duyệt hiện đại để chạy ngoại tuyến. Để sửa mã nguồn, dùng Node.js 22 hoặc 24 và chạy các lệnh dưới đây trong thư mục đã giải nén.

```bash
npm ci
npm run dev
npm test
npm run demo
```

`npm run demo` tạo bản Vite trong `dist` và đóng gói lại HTML mở trực tiếp. Mã giao diện nằm trong `src/main.jsx`, `src/charts.jsx` và `src/styles.css`. Engine thuần JavaScript và các hệ số nằm trong `src/model.js`. Ứng dụng dùng React, Vite, Tailwind CSS, Lucide React và Recharts.

## Trình diễn
Ứng dụng mở tại ngày 16 của kịch bản Phục hồi chậm để hiện quỹ đạo đã tính. Chọn một kịch bản để quay về ngày 0 và đặt lịch sốc cho ngày 1. Dùng Chạy mô phỏng hoặc Bước +1 ngày để tiến thời gian. Kích hoạt cú sốc cá voi tiến một ngày và áp dụng cú sốc theo phần trăm cung ngay trước bước đó. Đặt lại đưa mô hình về ngày 0 và xóa lịch sốc. Kéo thanh tham số sẽ tính lại chính lịch sốc cho tới ngày đang xem. Tệp CSV chứa trạng thái từng ngày và các tham số, với tiền hoặc lượng token tính theo triệu trừ giá trên mỗi token và các tỷ lệ.

## Kết quả chuẩn đối chiếu
| Kịch bản | Giá thấp nhất | Kết quả tại ngày 100 |
| --- | --- | --- |
| Thị trường ổn định | 0,9721 USD | Về vùng neo và làm tròn thành 1,000 USD |
| Phục hồi chậm | 0,8791 USD | Về vùng neo và làm tròn thành 1,000 USD |
| Vòng xoáy Terra/LUNA | 0 USD | Chuyển sang chế độ sụp đổ ngày 5 và stablecoin về 0 |

## Đọc mô hình
Mô hình giảm dạng, bước 1 ngày. S₀ biểu diễn nguồn cung ở tỷ giá neo một USD trên mỗi stablecoin. V₀ là vốn hóa token hấp thụ ban đầu. Cung token hấp thụ khởi tạo ở 100 triệu. Dự trữ BTC/USDC là quỹ ngoại sinh quy về USD, giá trị đánh dấu không biến động độc lập trong các kịch bản này. Quỹ mua và đốt stablecoin trước arbitrage, mỗi bước chịu giới hạn mua lại nội sinh và chung trần khả năng đốt với arbitrage. Token đúc được tính theo giá đầu bước. Giá token hấp thụ bằng vốn hóa chia cung, với vốn hóa suy giảm theo cường độ đổi, niềm tin và trạng thái pool.

Ba nhóm dùng quy tắc phản ứng tổng hợp theo tỷ lệ. Tỷ lệ của mỗi nhóm có mẫu số riêng. Đây là mô hình theo nhóm tác nhân, chưa mô phỏng từng ví cá thể. Trạng thái sụp đổ sử dụng các ngưỡng giả định trong code và được giữ cho các ngày sau. Kịch bản Terra/LUNA dùng dữ liệu tổng hợp và lấy cảm hứng từ biến cố lịch sử. Các hệ số được chọn để minh họa ba chế độ, chưa ước lượng từ dữ liệu thị trường. Ứng dụng là SPA nghiên cứu chạy cục bộ.

Xem mô hình toán học ngay trong web. Tài liệu bối cảnh lịch sử [Runs on Stablecoins, Federal Reserve Bank of New York](https://libertystreeteconomics.newyorkfed.org/2023/07/runs-on-stablecoins/).
