// config/personal.js — Tính năng CHỈ có ở bản cá nhân (release/ticket-writer-personal.html): Ticket report, bookmark lấy cả Business ZIP.
// Bản team (release/ticket-writer.html) bỏ file này cùng mọi dòng nằm giữa <!-- personal --> … <!-- /personal --> trong index.html.
(function (registry) {
  'use strict';

  const { setPersonal } = registry;

  setPersonal({
    // Ticket report: dán link ticket + chọn point. Mở bằng nút Report hoặc Alt+H; trong hộp Alt+1… = chọn point thứ 1… và lưu luôn.
    report: {
      storageKey: 'ticketWriter.report.v1',   // KHÔNG ĐỔI: đổi là mất số liệu đã ghi
      points: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5],   // nút point (giống thang trong Ticket Report.xlsx), thứ tự = Alt+1…Alt+9
      keepMonths: 3,                          // giữ nguyên 3 tháng gần nhất (kể cả tháng này); cũ hơn thì nén gzip, vẫn giữ mãi
      openKey: 'h',                           // Alt+H mở hộp Ticket report
      // Ticket 2 staff (KPI mới): point × 1.3, người close được 70% của số đó, người còn lại 60%. Key close / help lưu trong dữ liệu: KHÔNG ĐỔI.
      twoStaff: {
        multiplier: 1.3,   // giống ticketPoints.outcomeShares trong config/app.js: đổi thì đổi cả 2
        shares: { close: 0.7, help: 0.6 },
        labels: { '': '1 staff', close: '2 staff · mình close', help: '2 staff · người khác close' }
      }
    },

    // Bookmark "Lấy thông tin tiệm": trang Lead lấy thêm Business ZIP (bản team không lấy). Đổi ở đây thì phải kéo lại bookmark.
    // ZIP là ô chọn (react-select) không có name cố định => lấy mọi ô chọn có giá trị, giữ ô có dạng ZIP; nhiều ô khác nhau thì bỏ ZIP.
    shopGrab: { zip: '.react-select__input-container[data-value]', zipPattern: '^\\d{5}(-\\d{4})?$' },
    shopInfoFields: ['zip']   // trường thêm được nhận khi Dán thông tin tiệm
  });
})(window.TW.registry);
