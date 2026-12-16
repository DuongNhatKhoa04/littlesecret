// tests/ticket-points.test.js — Point cuối tháng từ file CSV: đọc CSV (ngoặc kép, dấu phẩy, xuống dòng trong ô), tìm dòng tên cột,
// point = số sau # ở Type (thiếu # lấy số cuối), nhóm theo tháng Resolved At, case 2 staffs × 1.3 × 70% / 60% theo Resolved By, Outcome lạ liệt kê riêng. Dữ liệu giả, không có tiệm thật.
(function (TW) {
  'use strict';

  const { test, assertEqual } = TW.tests;
  const D = TW.domain;
  const A = TW.application;
  const context = A.context.createContext(TW.registry);
  const config = context.app.ticketPoints;

  // Giống file xuất thật: 2 dòng tiêu đề + dòng trống trước dòng tên cột, ô có dấu phẩy / ngoặc kép
  const CSV = [
    'Tickets', '"Records exported: 8"', '',
    'Status,ID,Name,Subject,Outcome,Type,"Resolved At","Resolved By"',
    'Resolved,1,"NAILS A (MR A, OWNER)",x,Completed,"TECH - ABC Support #0.5","11/6/2026 10:42 AM","Ryan Duong (Tech)"',
    'Resolved,2,"NAILS B ""VIP""",x,Completed,"Tech - POS / HARDWARE Issue #3","11/10/2026 7:08 AM","Ryan Duong (Tech)"',
    'Resolved,3,NAILS C,x,"Completed by 2 staffs #2","Tech - Send SMS / Promotion #1.5","11/12/2026 1:00 PM","Ryan  Duong (Tech )"',
    'Resolved,4,NAILS D,x,Completed,"Tech - Setup Dual Pricing 0.5","11/13/2026 9:00 AM","Ryan Duong (Tech)"',
    'Resolved,5,NAILS E,x,Completed,"Tech - Request","11/14/2026 9:00 AM","Ryan Duong (Tech)"',
    'Resolved,6,NAILS F,x,Completed,"TECH - ABC Support #0.5","10/31/2026 11:59 PM","Ryan Duong (Tech)"',
    'Resolved,7,NAILS G,x,Transferred,"Tech - Other #1","11/15/2026 9:00 AM","Ryan Duong (Tech)"',
    'Resolved,8,NAILS H,x,"Completed by 2 staffs #2","TECH - ABC Support #0.5","11/16/2026 9:00 AM","Viggo Nguyen (Tech)"',
    ''
  ].join('\r\n');

  test('csv: ô trong ngoặc kép có dấu phẩy, "" và xuống dòng; BOM, \\r\\n', () => {
    assertEqual(D.csv.parseCsv('﻿a,"b, c","d ""x""","e\nf"\r\n1,2'), [['a', 'b, c', 'd "x"', 'e\nf'], ['1', '2']]);
  });

  test('point: số sau # ở Type; gõ thiếu # thì lấy số cuối; không có số => null. Tháng theo Resolved At', () => {
    const { pointOf, monthOf } = D.ticketPoints;
    assertEqual([pointOf('TECH - ABC Support #0.5'), pointOf('Build 1 Terminal  #1.5'), pointOf('Setup Dual Pricing 0.5'), pointOf('Tech - Request'), pointOf('Re-Setup POS [Non-BN] #2')],
      [0.5, 1.5, 0.5, null, 2]);
    assertEqual([monthOf('11/6/2026 10:42 AM'), monthOf('1/2/2027 1:00 PM'), monthOf('')], ['2026-11', '2027-01', '']);
  });

  test('point theo tháng: 2 staffs => point Type × 1.3 × 70% nếu Resolved By là mình, × 60% nếu người khác / chưa nhập tên; Outcome lạ liệt kê riêng', () => {
    const rows = D.csv.parseCsv(CSV);
    const result = D.ticketPoints.estimatePoints({ rows, config, techName: ' ryan duong ' });
    assertEqual(result.months.map(month => month.month), ['2026-11', '2026-10']);   // mới nhất trước
    const november = result.months[0];
    // 0.5 + 3 + 1.5 × 0.91 + 0.5 + 1 + 0.5 × 0.78 = 6.755 → 6.76
    assertEqual([november.tickets, november.total, november.special.count, november.special.total, november.special.withoutTotal], [7, 6.76, 1, 1, 5.76]);
    assertEqual([november.shared.count, november.shared.closed, november.shared.typeTotal, november.shared.total], [2, 1, 2, 1.76]);
    const [nailsC, nailsH] = november.shared.items;
    assertEqual([nailsC.name, nailsC.role, nailsC.share, nailsH.resolvedBy, nailsH.role, nailsH.share, nailsH.point], ['NAILS C', 'close', 0.91, 'Viggo Nguyen (Tech)', 'help', 0.78, 0.39]);
    assertEqual(november.byPoint.map(row => [row.point, row.count, row.total]), [[0.39, 1, 0.39], [0.5, 2, 1], [1, 1, 1], [1.365, 1, 1.37], [3, 1, 3]]);
    assertEqual([november.special.items[0].name, november.special.items[0].outcome], ['NAILS G', 'Transferred']);
    assertEqual(november.byType.find(row => row.type === 'Tech - Send SMS / Promotion #1.5'), { type: 'Tech - Send SMS / Promotion #1.5', point: 1.5, count: 1, total: 1.37 });
    assertEqual([november.noPoint.map(ticket => ticket.type), november.byType[0].type], [['Tech - Request'], 'Tech - POS / HARDWARE Issue #3']);
    assertEqual([result.months[1].total, result.months[1].special.count, result.months[1].shared.count], [0.5, 0, 0]);
    // Chưa nhập tên tech: cả 2 case tính như người khác close (1.5 × 0.78 + 0.5 × 0.78)
    const anonymous = D.ticketPoints.estimatePoints({ rows, config }).months[0];
    assertEqual([anonymous.shared.closed, anonymous.shared.total, anonymous.total], [0, 1.56, 6.56]);
    assertEqual(D.ticketPoints.techKey('Tu Ta  (Tech )'), 'tu ta');
  });

  test('point: file không đúng (thiếu cột / không có ticket) => báo lỗi, service đọc file không được => unreadable', async () => {
    const { estimatePoints } = D.ticketPoints;
    assertEqual([estimatePoints({ rows: [['a', 'b'], ['1', '2']], config }), estimatePoints({ rows: D.csv.parseCsv(CSV.split('\r\n').slice(0, 4).join('\n')), config })],
      [{ error: 'noHeader' }, { error: 'noTickets' }]);
    const memory = {};
    const storage = { read: (key) => (key in memory ? memory[key] : null), write: (key, value) => { memory[key] = value; return true; } };
    const service = A.ticketPointsService.createTicketPointsService({ context, files: { readText: async () => null }, storage });
    assertEqual([service.setTechName('Ryan Duong'), await service.load(new Blob(['x']))], [null, { error: 'unreadable' }]);
    const ok = A.ticketPointsService.createTicketPointsService({ context, files: { readText: async () => CSV }, storage });
    assertEqual([ok.techName(), (await ok.load(new Blob(['x']))).months[0].total], ['Ryan Duong', 6.76]);   // tên tech lưu trên máy
    assertEqual(ok.setTechName('').months[0].total, 6.56);   // đổi tên => tính lại file đang mở
  });
})(window.TW);
