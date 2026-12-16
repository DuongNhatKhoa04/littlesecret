// tests/report.test.js — Ticket report (bản cá nhân): ghi link + point, trùng link, target từng tháng, hết tháng tải HTML 1 lần, nén tháng cũ, dữ liệu hỏng.
(function (TW) {
  'use strict';

  const { test, assertEqual, assert } = TW.tests;
  const R = TW.domain.ticketReport;
  const { buildReportHtml } = TW.domain.ticketReportHtml;
  const { createTicketReportService } = TW.application.ticketReportService;
  const config = TW.registry.personal().report;

  // Packer giả: không dùng CompressionStream thật (headless giờ ảo đôi khi treo khi đọc stream)
  const packer = { pack: async (text) => 'Z' + text, unpack: async (packed) => packed.startsWith('Z') ? packed.slice(1) : null };

  function setup(saved, { date = new Date(2026, 11, 15, 9, 30), writeOk = true } = {}) {
    const data = { [config.storageKey]: saved };
    const storage = { read: (key) => data[key] === undefined ? null : data[key], write: (key, value) => { if (writeOk) data[key] = JSON.parse(JSON.stringify(value)); return writeOk; } };
    const downloads = [];
    // Không đọc File thật (headless giờ ảo đôi khi treo khi đọc Blob): file giả là { text }
    const files = { download: (fileName, text, type) => downloads.push({ fileName, text, type }),
      readJson: async (file) => { try { return JSON.parse(file.text); } catch (error) { return undefined; } } };
    let now = date;
    let tick = 0;
    const service = createTicketReportService({ config, storage, packer, files, now: () => new Date(now.getTime() + tick++) });
    return { data, downloads, service, setNow: (next) => { now = next; } };
  }
  const saved = (setupResult) => setupResult.data[config.storageKey];

  test('report: ghi link + point vào tháng hiện tại; link trống => empty; trùng link trong tháng => duplicate, cho phép thì ghi', () => {
    const { service, ...rest } = setup(null);
    assertEqual([service.add({ link: '  ', point: 1 }), service.add({ link: ' https://t/1 ', point: 1.5 })], ['empty', 'saved']);
    assertEqual(service.add({ link: 'HTTPS://T/1', point: 1 }), 'duplicate');
    assertEqual(service.add({ link: 'https://t/1', point: 1, allowDuplicate: true }), 'saved');
    const month = saved(rest).months['2026-12'];
    assertEqual([month.entries.length, month.entries[0].link, month.entries[0].point], [2, 'https://t/1', 1.5]);
    const summary = R.summarizeMonth({ ...month, target: 5 });
    assertEqual([summary.count, summary.points, summary.target, summary.percent, summary.missing], [2, 2.5, 5, 50, 2.5]);
  });

  test('report: target lưu riêng từng tháng; xóa 1 dòng theo giờ ghi; không lưu được => unsaved', async () => {
    const { service, ...rest } = setup(null);
    service.add({ link: 'a', point: 1 });
    service.add({ link: 'b', point: 2 });
    service.setPlan('2026-12', { target: 120 });
    service.setPlan('2026-12', { workingDays: 22 });
    service.setPlan('2026-11', { target: 100 });
    const { data } = await service.readMonth('2026-12');
    service.remove('2026-12', data.entries[0].at);
    const months = saved(rest).months;
    assertEqual(months['2026-12'].workingDays, 22);
    assertEqual([months['2026-12'].target, months['2026-11'].target, months['2026-12'].entries.map(e => e.link)], [120, 100, ['b']]);
    assertEqual(setup(null, { writeOk: false }).service.add({ link: 'x', point: 1 }), 'unsaved');
  });

  test('report: mở app tháng mới => tải HTML tháng trước 1 lần; giữ 3 tháng gần nhất, cũ hơn nén nhưng vẫn đọc / tải được', async () => {
    const entry = (link) => ({ link, point: 1, at: new Date(2026, 7, 3, 10).getTime() });
    const result = setup({ months: {
      '2026-08': { target: 10, entries: [entry('aug')], exported: true },
      '2026-09': { target: 0, entries: [], exported: false },
      '2026-11': { target: 50, entries: [entry('nov')], exported: false }
    } });
    assertEqual(await result.service.closeFinishedMonths(), '2026-11');
    assertEqual([result.downloads.length, result.downloads[0].fileName, result.downloads[0].type], [1, 'ticket-report-2026-11.html', 'text/html']);
    const report = saved(result);
    assertEqual([Object.keys(report.months).sort(), Object.keys(report.archived), report.months['2026-11'].exported], [['2026-11'], ['2026-08', '2026-09'], true]);
    assertEqual(await result.service.closeFinishedMonths(), null);   // đã tải rồi thì không tải lại
    assertEqual(result.downloads.length, 1);
    const old = await result.service.readMonth('2026-08');
    assertEqual([old.archived, old.data.target, old.data.entries[0].link, result.service.isArchived('2026-08')], [true, 10, 'aug', true]);
    assertEqual(result.service.remove('2026-08', old.data.entries[0].at), false);   // tháng đã nén chỉ xem
    assertEqual(result.service.months(), ['2026-12', '2026-11', '2026-09', '2026-08']);
    assert(await result.service.downloadHtml('2026-08'));
  });

  test('report: 2 staff = point × 1.3, người close 70%, người khác close 60%; đổi được trên dòng đã ghi; staff lạ bị bỏ', async () => {
    const rule = config.twoStaff;
    const { service, ...rest } = setup(null);
    service.add({ link: 'a', point: 1, staff: 'close' });
    service.add({ link: 'b', point: 2, staff: 'help' });
    service.add({ link: 'c', point: 1, staff: 'hack' });
    service.setPlan('2026-12', { target: 10, workingDays: 2 });
    const month = saved(rest).months['2026-12'];
    assertEqual(month.entries.map(e => e.staff), ['close', 'help', undefined]);
    assertEqual(month.entries.map(e => Math.round(R.entryPoints(e, rule) * 100) / 100), [0.91, 1.56, 1]);
    assertEqual(R.summarizeMonth(month, rule).points, 3.47);
    assertEqual(R.summarizeMonth(month).points, 4);   // không có rule => point gốc
    assertEqual(R.summarizeDay(month, new Date(2026, 11, 15), rule).points, 3.47);
    service.setStaff('2026-12', month.entries[2].at, 'close');
    service.setStaff('2026-12', month.entries[0].at, '');
    const after = saved(rest).months['2026-12'];
    assertEqual([after.entries[0].staff, after.entries[2].staff, R.summarizeMonth(after, rule).points], [undefined, 'close', 3.47]);
    const { html } = buildReportHtml({ month: '2026-12', data: after, twoStaff: rule });
    assert(html.includes('<td>1.56<div class="note">2 staff · người khác close (2 × 1.3 × 60%)</div></td>') && html.includes('<b>3.47</b>'), html);
  });

  test('report: sửa point gốc của dòng đã ghi (giữ 2 staff); point lạ thì giữ; 0.5 × 1.3 × 70% làm tròn 0.46', () => {
    const { service, ...rest } = setup(null);
    service.add({ link: 'a', point: 0.5, staff: 'close' });
    const at = saved(rest).months['2026-12'].entries[0].at;
    assertEqual(R.summarizeMonth(saved(rest).months['2026-12'], config.twoStaff).points, 0.46);
    service.setPoint('2026-12', at, 2);
    service.setPoint('2026-12', at, -1);
    const entry = saved(rest).months['2026-12'].entries[0];
    assertEqual([entry.point, entry.staff, R.summarizeMonth(saved(rest).months['2026-12'], config.twoStaff).points], [2, 'close', 1.82]);
    assertEqual([TW.domain.ticketReportHtml.formatPoints(0.5 * 1.3 * 0.7), R.roundPoints(0.1 + 0.2)], ['0.46', 0.3]);
  });

  test('report: nhập file có đánh dấu 2 staff => dòng đã có trên máy chưa đánh dấu thì nhận staff; đã chọn trên máy thì giữ', () => {
    const entry = (at, staff) => ({ link: 'l' + at, point: 1, at, ...(staff ? { staff } : {}) });
    const month = (entries) => ({ months: { '2026-12': { target: 0, workingDays: 0, entries, exported: false } }, archived: {}, backupDay: '' });
    const result = TW.domain.ticketReportFile.mergeReports(month([entry(1), entry(2, 'close'), entry(3)]), month([entry(1, 'help'), entry(2, 'help'), entry(3), entry(4, 'close')]));
    assertEqual([result.added, result.updated, result.report.months['2026-12'].entries.map(e => e.staff)], [1, 1, ['help', 'close', undefined, 'close']]);
  });

  test('report: dữ liệu hỏng / lạ bị bỏ; bản nén hỏng => readMonth null', async () => {
    const clean = R.sanitizeReport({ months: { '2026-12': { target: -1, entries: [{ link: 'x', point: 1, at: 1 }, { link: '', point: 1, at: 2 }, { link: 'y', point: 'a', at: 3 }] }, hack: {} }, archived: { '2026-01': 'bad', '2026-02': 5 } });
    assertEqual(clean, { months: { '2026-12': { target: 0, workingDays: 0, entries: [{ link: 'x', point: 1, at: 1 }], exported: false } }, archived: { '2026-01': 'bad' }, backupDay: '' });
    assertEqual([R.sanitizeReport(null), R.sanitizeReport('x')], [{ months: {}, archived: {}, backupDay: '' }, { months: {}, archived: {}, backupDay: '' }]);
    assertEqual(await setup(clean).service.readMonth('2026-01'), null);
    assertEqual([R.shiftMonth('2026-01', -1), R.shiftMonth('2026-12', 1), R.monthsToArchive({ months: { '2026-09': 0, '2026-10': 0 } }, { current: '2026-12', keepMonths: 3 })],
      ['2025-12', '2027-01', ['2026-09']]);
  });

  test('report HTML: escape chữ, chỉ link http(s) mới bấm được, point theo ngày', () => {
    const at = new Date(2026, 11, 2, 8, 5).getTime();
    const { fileName, html } = buildReportHtml({ month: '2026-12', data: { target: 4, entries: [
      { link: 'https://t/1?a=1&b=<x>', point: 1.5, at }, { link: 'javascript:alert(1)', point: 0.5, at: at + 1 }
    ] } });
    assertEqual(fileName, 'ticket-report-2026-12.html');
    assert(html.includes('<a href="https://t/1?a=1&amp;b=&lt;x&gt;"'), 'link http phải là <a> đã escape');
    assert(!html.includes('href="javascript:'), 'không tạo link javascript:');
    assert(html.includes('<b>2</b><span>point</span>') && html.includes('50%') && html.includes('02/12 08:05'), 'tổng point, % target, ngày giờ');
  });

  test('report: ticket đầu tiên mỗi ngày tự tải 1 file JSON toàn bộ report; ngày mới thì tải tiếp; không lưu được => tải ngay', () => {
    const result = setup(null);
    result.service.add({ link: 'a', point: 1 });
    result.service.add({ link: 'b', point: 2 });
    assertEqual(result.downloads.map(file => file.fileName), ['ticket-report-2026-12-15.json']);
    assertEqual(saved(result).backupDay, '2026-12-15');
    result.setNow(new Date(2026, 11, 16, 8));
    result.service.add({ link: 'c', point: 1 });
    const file = JSON.parse(result.downloads[1].text);
    assertEqual([result.downloads.length, result.downloads[1].fileName, file.format, file.report.months['2026-12'].entries.map(entry => entry.link)],
      [2, 'ticket-report-2026-12-16.json', 'ticket-writer-report', ['a', 'b', 'c']]);
    const full = setup(null, { writeOk: false });
    assertEqual([full.service.add({ link: 'x', point: 1 }), full.service.add({ link: 'y', point: 1 }), full.downloads.length], ['unsaved', 'unsaved', 2]);
  });

  test('report: nhập file sao lưu gộp vào máy, không xóa gì; trùng dòng không thêm 2 lần; file lạ => null', async () => {
    const source = setup(null);
    source.service.add({ link: 'a', point: 1 });
    source.service.add({ link: 'b', point: 2 });
    source.service.setPlan('2026-12', { target: 100, workingDays: 20 });
    source.setNow(new Date(2026, 11, 16, 8));
    source.service.add({ link: 'c', point: 1 });   // file ngày 16 có a, b, c + target
    const backup = { text: source.downloads[1].text };

    const lost = setup(null, { date: new Date(2026, 11, 17, 9) });   // máy bị xóa dữ liệu, đã ghi lại 1 ticket mới
    lost.service.add({ link: 'd', point: 3 });
    assertEqual(await lost.service.importFile(backup), { added: 3, updated: 0, saved: true });
    assertEqual(await lost.service.importFile(backup), { added: 0, updated: 0, saved: true });
    const month = saved(lost).months['2026-12'];
    assertEqual([month.entries.map(entry => entry.link), month.target, month.workingDays], [['a', 'b', 'c', 'd'], 100, 20]);
    assertEqual([await lost.service.importFile({ text: '{"format":"ticket-writer-backup"}' }), await lost.service.importFile({ text: 'hỏng' })], [null, null]);
    const kept = TW.domain.ticketReportFile.mergeReports(
      { months: { '2026-12': { target: 50, entries: [], exported: false } }, archived: { '2026-01': 'mine' }, backupDay: '' },
      { months: { '2026-12': { target: 80, entries: [], exported: false } }, archived: { '2026-01': 'theirs', '2026-02': 'new' }, backupDay: '' }).report;
    assertEqual([kept.months['2026-12'].target, kept.archived], [50, { '2026-01': 'mine', '2026-02': 'new' }]);
  });

  test('report KPI: KPI / ngày = target / số ngày làm làm tròn lên; ngày đã làm = số ngày có ticket; còn thiếu chia đều ngày còn lại', () => {
    const at = (day, hour = 9) => new Date(2026, 11, day, hour).getTime();
    const entries = [{ link: 'a', point: 5, at: at(1) }, { link: 'b', point: 5, at: at(1, 15) }, { link: 'c', point: 2, at: at(2) }];
    const kpi = R.summarizeMonth({ target: 250, workingDays: 22, entries, exported: false });
    assertEqual([kpi.kpiPerDay, kpi.points, kpi.missing, kpi.daysWorked, kpi.daysLeft, kpi.needPerDay], [12, 12, 238, 2, 20, 12]);
    const unset = R.summarizeMonth({ target: 250, workingDays: 0, entries, exported: false });
    assertEqual([unset.kpiPerDay, unset.needPerDay], [0, 0]);
    const done = R.summarizeMonth({ target: 10, workingDays: 2, entries, exported: false });
    assertEqual([done.missing, done.needPerDay, done.daysLeft], [0, 0, 0]);
    assertEqual(R.setPlan(R.sanitizeReport(null), { month: '2026-12', workingDays: 21.7 }).months['2026-12'], { target: 0, workingDays: 21, entries: [], exported: false });
  });

  test('report hôm nay: point trong ngày; mục tiêu ngày = còn thiếu tới hết hôm trước / ngày làm còn lại kể cả hôm nay, không nhảy khi ghi thêm', () => {
    const at = (day, hour = 9) => new Date(2026, 11, day, hour).getTime();
    const before = [{ link: 'a', point: 10, at: at(1) }, { link: 'b', point: 8, at: at(2) }];   // 2 ngày đã làm, 18 point
    const plan = { target: 190, workingDays: 25, exported: false };
    const today = new Date(2026, 11, 3, 14);
    const empty = R.summarizeDay({ ...plan, entries: before }, today);
    // (190 - 18) / (25 - 2) = 7.48 → 8
    assertEqual(empty, { count: 0, points: 0, goal: 8, missing: 8, percent: 0 });
    const some = R.summarizeDay({ ...plan, entries: [...before, { link: 'c', point: 0.5, at: at(3, 8) }, { link: 'd', point: 1.5, at: at(3, 13) }] }, today);
    assertEqual(some, { count: 2, points: 2, goal: 8, missing: 6, percent: 25 });
    const done = R.summarizeDay({ ...plan, entries: [...before, { link: 'e', point: 9, at: at(3) }, { link: 'f', point: 1, at: at(4) }] }, today);
    assertEqual([done.points, done.missing, done.percent], [9, 0, 113]);   // ticket ngày mai không tính vào hôm nay
    assertEqual(R.summarizeDay({ target: 0, workingDays: 0, entries: before, exported: false }, new Date(2026, 11, 2, 23)), { count: 1, points: 8, goal: 0, missing: 0, percent: 0 });
  });

  test('report note: tùy chọn, lưu cùng dòng (trim, tối đa 3000 ký tự); trống thì không có trường note; vào file HTML đã escape', () => {
    const result = setup(null);
    result.service.add({ link: 'a', point: 1, note: '  Overtake $42\n- check bank  ' });
    result.service.add({ link: 'b', point: 1, note: '   ' });
    result.service.add({ link: 'c', point: 1 });
    const entries = saved(result).months['2026-12'].entries;
    assertEqual([entries[0].note, 'note' in entries[1], 'note' in entries[2]], ['Overtake $42\n- check bank', false, false]);
    assertEqual(R.sanitizeReport({ months: { '2026-12': { entries: [{ link: 'x', point: 1, at: 1, note: 'n'.repeat(4000) }] } } }).months['2026-12'].entries[0].note.length, 3000);
    const { html } = buildReportHtml({ month: '2026-12', data: { target: 0, workingDays: 0, entries: [{ link: 'x', point: 1, at: 1, note: '<b>lỗi</b>' }] } });
    assert(html.includes('<div class="note">&lt;b&gt;lỗi&lt;/b&gt;</div>'), 'note phải escape');
  });

  test('report: Sao lưu ngay tải file đủ mọi ticket tới giờ, mỗi lần bấm 1 file; không đổi lịch tự tải ticket đầu ngày', () => {
    const result = setup(null);
    ['a', 'b', 'c'].forEach(link => result.service.add({ link, point: 1 }));
    result.service.backupNow();
    const file = JSON.parse(result.downloads[1].text);
    assertEqual([result.downloads.length, result.downloads[1].fileName, file.report.months['2026-12'].entries.length], [2, 'ticket-report-2026-12-15.json', 3]);
    result.setNow(new Date(2026, 11, 16, 8));
    result.service.add({ link: 'd', point: 1 });
    assertEqual(result.downloads.map(item => item.fileName).slice(2), ['ticket-report-2026-12-16.json']);
  });

  test('report tên ticket: title (tiêu đề trang khi dán link) lưu gọn 1 dòng, trống thì không lưu; HTML hiện tên, link nằm trong href', () => {
    const result = setup(null);
    result.service.add({ link: 'https://portal/v2/helpdesk/ticket/354773', point: 1.5, title: '  Ticket 354773:\n LUXURY NAILS AND HAIR ' });
    result.service.add({ link: 'https://portal/t/2', point: 1, title: ' ' });
    const entries = saved(result).months['2026-12'].entries;
    assertEqual([entries[0].title, 'title' in entries[1]], ['Ticket 354773: LUXURY NAILS AND HAIR', false]);
    const { html } = buildReportHtml({ month: '2026-12', data: { target: 0, workingDays: 0, entries } });
    assert(html.includes('<a href="https://portal/v2/helpdesk/ticket/354773" target="_blank" rel="noopener noreferrer">Ticket 354773: LUXURY NAILS AND HAIR</a>'), 'hiện tên, href là link');
    assert(html.includes('>https://portal/t/2</a>'), 'không tên thì hiện link');
  });
})(window.TW);
