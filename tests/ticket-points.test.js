// tests/ticket-points.test.js — Point cuối tháng từ file CSV: đọc CSV (ngoặc kép, dấu phẩy, xuống dòng trong ô), tìm dòng tên cột,
// point = số sau # ở Type (thiếu # lấy số cuối), nhóm theo tháng Resolved At, case 2 staffs × 0.6, Outcome lạ liệt kê riêng. Dữ liệu giả, không có tiệm thật.
(function (TW) {
  'use strict';

  const { test, assertEqual } = TW.tests;
  const D = TW.domain;
  const A = TW.application;
  const context = A.context.createContext(TW.registry);
  const config = context.app.ticketPoints;

  // Giống file xuất thật: 2 dòng tiêu đề + dòng trống trước dòng tên cột, ô có dấu phẩy / ngoặc kép
  const CSV = [
    'Tickets', '"Records exported: 7"', '',
    'Status,ID,Name,Subject,Outcome,Type,"Resolved At"',
    'Resolved,1,"NAILS A (MR A, OWNER)",x,Completed,"TECH - ABC Support #0.5","11/6/2026 10:42 AM"',
    'Resolved,2,"NAILS B ""VIP""",x,Completed,"Tech - POS / HARDWARE Issue #3","11/10/2026 7:08 AM"',
    'Resolved,3,NAILS C,x,"Completed by 2 staffs #2","Tech - Send SMS / Promotion #1.5","11/12/2026 1:00 PM"',
    'Resolved,4,NAILS D,x,Completed,"Tech - Setup Dual Pricing 0.5","11/13/2026 9:00 AM"',
    'Resolved,5,NAILS E,x,Completed,"Tech - Request","11/14/2026 9:00 AM"',
    'Resolved,6,NAILS F,x,Completed,"TECH - ABC Support #0.5","10/31/2026 11:59 PM"',
    'Resolved,7,NAILS G,x,Transferred,"Tech - Other #1","11/15/2026 9:00 AM"',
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

  test('point theo tháng: 2 staffs => point Type × 0.6 (người resolve); Outcome lạ cộng đủ, liệt kê riêng + tổng nếu bỏ; ticket không point tách riêng', () => {
    const result = D.ticketPoints.estimatePoints({ rows: D.csv.parseCsv(CSV), config });
    assertEqual(result.months.map(month => month.month), ['2026-11', '2026-10']);   // mới nhất trước
    const november = result.months[0];
    // 0.5 + 3 + 1.5 × 0.6 + 0.5 + 1 = 5.9
    assertEqual([november.tickets, november.total, november.special.count, november.special.total, november.special.withoutTotal], [6, 5.9, 1, 1, 4.9]);
    assertEqual([november.shared.count, november.shared.typeTotal, november.shared.total], [1, 1.5, 0.9]);
    const nailsC = november.shared.items[0];
    assertEqual([nailsC.name, nailsC.typePoint, nailsC.share, nailsC.point], ['NAILS C', 1.5, 0.6, 0.9]);
    assertEqual(november.byPoint, [{ point: 0.5, count: 2, total: 1 }, { point: 0.9, count: 1, total: 0.9 }, { point: 1, count: 1, total: 1 }, { point: 3, count: 1, total: 3 }]);
    assertEqual([november.special.items[0].name, november.special.items[0].outcome], ['NAILS G', 'Transferred']);
    assertEqual(november.byType.find(row => row.type === 'Tech - Send SMS / Promotion #1.5'), { type: 'Tech - Send SMS / Promotion #1.5', point: 1.5, count: 1, total: 0.9 });
    assertEqual([november.noPoint.map(ticket => ticket.type), november.byType[0].type], [['Tech - Request'], 'Tech - POS / HARDWARE Issue #3']);
    assertEqual([result.months[1].total, result.months[1].special.count, result.months[1].shared.count], [0.5, 0, 0]);
  });

  test('point: file không đúng (thiếu cột / không có ticket) => báo lỗi, service đọc file không được => unreadable', async () => {
    const { estimatePoints } = D.ticketPoints;
    assertEqual([estimatePoints({ rows: [['a', 'b'], ['1', '2']], config }), estimatePoints({ rows: D.csv.parseCsv(CSV.split('\r\n').slice(0, 4).join('\n')), config })],
      [{ error: 'noHeader' }, { error: 'noTickets' }]);
    const service = A.ticketPointsService.createTicketPointsService({ context, files: { readText: async () => null } });
    assertEqual(await service.load(new Blob(['x'])), { error: 'unreadable' });
    const ok = A.ticketPointsService.createTicketPointsService({ context, files: { readText: async () => CSV } });
    assertEqual((await ok.load(new Blob(['x']))).months[0].total, 5.9);
  });
})(window.TW);
