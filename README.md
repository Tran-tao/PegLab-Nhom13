# PegLab · Nhóm 13 PTIT

Bài tập lớn môn Tiền số và Công nghệ Blockchain. Dự án mô hình hóa mất neo giá và rút tiền hàng loạt ở stablecoin thuật toán dưới cú sốc thanh khoản. Lõi TypeScript chuyển trực tiếp từ `src/model.js` của PegLab ABM SoSanh và dùng chung cho Vite, Web Worker, Vitest và script Hardhat. Mỗi bước là một ngày. Mọi kịch bản chạy đến ngày 100.

## Trình chiếu nhanh và cài mã nguồn

Cần Node.js 22.18 trở lên. Giải nén toàn bộ ZIP, mở CMD tại thư mục có `package.json`.

```bat
npm run offline
```

Mở http://127.0.0.1:4173. Lệnh trên dùng bản dựng và snapshot đi kèm. Lần đầu tải UI từ server cục bộ, service worker lưu app và dữ liệu để dùng khi mất kết nối. `offline` phục vụ tệp tĩnh. Dùng chế độ phát triển khi cần API qua proxy hoặc Hardhat.

```bat
npm ci
npm run dev
```

Mặc định dùng http://127.0.0.1:5173. Giữ CMD mở khi demo. `npm run lint`, `npm run type-check`, `npm test` và `npm run build` lần lượt kiểm tra mã, kiểu, test, và tạo lại thư mục dist. Cần Internet ở lần cài phụ thuộc.

## Sáu tab

- **Tổng quan** giải thích cơ chế S/V và cho đổi đầu vào bảng lợi ích arbitrage. Với P = 0,90 USD, V mất giá 15%, chi phí 0, công thức là 0,10 − 0,15π và ngưỡng hòa vốn là 2/3.
- **Mô phỏng** chia sẻ kịch bản và lịch sốc với tab Blockchain. Dùng thanh ngày hoặc phím mũi tên để tua. Có ba preset, ô seed, diễn giải từng ngày, xuất CSV và xuất ảnh biểu đồ PNG. Giá theo USD mỗi token, cung và quỹ theo triệu.
- **Monte Carlo** mặc định chạy 20 seed mẫu của báo cáo. Có 20/100/500/1.000 seed, khoảng Wilson 95%, dải 10–90% và 5–95%, histogram ngày sụp đổ, cùng hai seed do người dùng chọn. Cùng seed, tham số và lịch sốc tái lập quỹ đạo. Khoảng Wilson là xấp xỉ nhị thức để mô tả bất định do lấy mẫu trong mô hình.
- **Độ nhạy** hỗ trợ hai trục dự trữ × α và ω × κ. Chế độ seed 42 đối chiếu Bảng 8. H là giá cuối kỳ đạt ngưỡng phục hồi. G là giá cuối kỳ dưới ngưỡng dù cờ chưa bật. Phép quét chạy trong worker riêng và có thể hủy. Số seed lớn có thể mất lâu trên máy chậm.
- **Dữ liệu thật** có Terra/LUNA, đối chứng USDC (SVB) và bảng theo dõi neo với giá và biểu đồ 30 ngày. Thời điểm lấy và URL gốc nằm trong từng JSON. Bảng neo có dữ liệu cache và snapshot dự phòng. Tự cập nhật mỗi hai phút khi để tab Theo dõi neo mở. Mỗi lần API lỗi giữ lại chuỗi gần nhất và hiển thị trạng thái.
- **Blockchain** xem biên nhận mẫu 2 ngày và 100 ngày hoặc nhập JSON. Chế độ trực tiếp triển khai và gửi từng giao dịch trên Hardhat, xác nhận sự kiện và số liệu so với kết quả JavaScript.

## Dữ liệu và phương pháp đối chiếu

Snapshot được tải trực tiếp từ DefiLlama vào ngày 02/12/2026 UTC. Dùng ID `coingecko:terrausd` và `coingecko:terra-luna` qua DefiLlama Coins để lấy chuỗi Terra đời cũ, `coingecko:usd-coin` cho USDC tháng 3/2023. Mốc được ghép với quan sát gần 00:00 UTC nhất trong ba giờ. Không nội suy giá. Snapshot Terra có 19/20 mốc phù hợp cho mỗi token; mốc 20/05 nằm ngoài cửa sổ ba giờ nên được để trống. `npm run snapshot` tải lại nguồn bằng curl; tệp hiện có chỉ được ghi khi lần tải tương ứng thành công. API giá và cung dùng proxy Vite tại localhost, rồi thử nguồn công khai trực tiếp khi proxy không khả dụng. Vốn hóa trên web là giá nhân cung lưu hành do DefiLlama trả về. Dấu thời gian tải không biểu thị giờ giao dịch spot.

Có thể nhập CSV UTF-8 với header `date,asset,price`: ngày UTC theo YYYY-MM-DD, mã UST, LUNA hoặc USDC và giá dương dùng dấu chấm thập phân. Mỗi tài sản chỉ có một mốc mỗi ngày. Dữ liệu dùng snapshot offline ngay cả khi API không truy cập được.

Backtest khóa ngày sốc 09/05/2022 và seed 42. Grid search thử 125 tổ hợp cộng cấu hình gốc làm ứng viên, chọn RMSE nhỏ nhất trên UST ở tập train. Mặc định train 01–12/05 và test 13–20/05, với 12 và 7 quan sát hợp lệ. Kết quả tại snapshot đi kèm:

| Giả định | Dự trữ | α | Sốc bán | RMSE test (USD) | MAE test (USD) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gốc | 5% | 1,9 | 35% | 0,08945 | 0,08536 |
| Hiệu chỉnh train | 0% | 1,9 | 25% | 0,15858 | 0,11663 |

Mốc giá cố định 1 USD có RMSE test 0,84746 USD. Hiệu chỉnh cho sai số test cao hơn cấu hình gốc. Phép đo chỉ phản ánh một cửa sổ lịch sử và cú sốc xác định trước. LUNA quan sát dùng trục riêng; token V là biến trong mô hình. Dữ liệu USDC cung cấp đối chứng về sự kiện khác, không dùng để fit mô hình S/V.

## Hardhat

Chạy dashboard bằng `npm run dev`. Mở cửa sổ CMD thứ hai tại thư mục dự án.

```bat
cd Blockchain
npm ci
npm run node
```

Chọn preset hoặc chỉnh seed ở **Mô phỏng**, rồi sang **Blockchain**, bấm **Deploy PegLedger** và **Phát lại 100 ngày**. Node dùng chain ID 31337 và cổng 8545. Các giá trị web dùng biến thể `PegLedgerPrecise.sol` với 12 chữ số thập phân để phát lại 100 ngày. ABI của chức năng quyết toán giữ cùng cấu trúc. Hợp đồng gốc `PegLedger.sol` và quy trình `npm run chain` vẫn kiểm chứng mẫu 2 ngày với 6 chữ số thập phân. Không dùng endpoint này ngoài môi trường cục bộ.

Từ cửa sổ khác trong `Blockchain`, có thể chạy `npm run replay:full -- collapse` hoặc `npm run replay:full -- stress`. Kịch bản `stable` cũng được hỗ trợ. Chạy `npm run compile:full` sau khi sửa biến thể Solidity. Script chia sẻ `src/model.ts`. Mỗi ngày đối chiếu bốn chỉ tiêu với dung sai 0,000005 triệu và so khớp số nguyên đã mã hóa. Ba phép thử từ chối kiểm tra ngày trùng, vượt trần và sai người vận hành. Các biên nhận mẫu chỉ đại diện cho lần chạy cục bộ đã ghi. Mục nhập JSON kiểm tra cấu trúc và số liệu trong tệp, không xác minh giao dịch bên ngoài.

## Giới hạn và nghiệm thu

Tác tử gộp lệnh theo ngày; tham số phản ứng, hệ số hồi neo và ngưỡng rủi ro là giả định. Giá S bị chặn trong [0, 1]. Sàn giá 0 và cờ sụp đổ hấp thụ ảnh hưởng đến đuôi quỹ đạo. Cung S bằng số dư ví cộng tồn kho thị trường. Cung V bằng số dư của nhóm giữ V. LP được quản lý dưới dạng cổ phần của pool.

Vitest kiểm tra số liệu ba kịch bản với dung sai 0,00005 với giá và 0,0005 với niềm tin dạng 0–1 và lượng V đúc, 14/20 seed, các quỹ đạo 42/48, Bảng 8, bảo toàn 64 tổ hợp × 100 ngày và đồng nhất fixed-point. Quyết toán cục bộ đã chạy đủ 100 ngày cho kịch bản sốc mạnh và phục hồi chậm. Phiên bản này triển khai Hardhat cục bộ; phần Sepolia là tùy chọn chưa triển khai.
