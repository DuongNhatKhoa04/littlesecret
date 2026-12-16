// src/domain/ticket-report.js — Ticket report cá nhân: mỗi tháng 1 target + số ngày làm + danh sách ticket (link, point, giờ ghi). Hàm thuần, trả object mới.
(function (TW) {
  'use strict';

  const MONTH_PATTERN = /^\d{4}-\d{2}$/;
  const MAX_LINK_LENGTH = 500;
  const MAX_NOTE_LENGTH = 3000;
  const MAX_TITLE_LENGTH = 300;

  const STAFF_ROLES = ['close', 'help'];

  /** @typedef {{ link: string, point: number, at: number, title?: string, note?: string, staff?: 'close'|'help' }} ReportEntry
   *  title: tên hiện thay link (tiêu đề trang, vd `Ticket 354773: LUXURY NAILS`) · note: ghi chú. Chỉ có khi không trống
   *  point: point của Type (chưa nhân) · staff: ticket 2 staff, close = mình close, help = người khác close; không có = 1 staff */
  /** @typedef {{ multiplier: number, shares: { close: number, help: number } }} TwoStaffRule   config/personal.js → report.twoStaff */
  /** @typedef {{ target: number, workingDays: number, entries: ReportEntry[], exported: boolean }} ReportMonth
   *  workingDays: số ngày đi làm trong tháng (0 = chưa nhập) · exported = đã tự tải file HTML khi hết tháng */
  /** @typedef {{ months: Object<string, ReportMonth>, archived: Object<string, string>, backupDay: string }} Report
   *  archived: tháng cũ đã nén (chuỗi gzip base64) · backupDay: ngày (2026-12-02) đã tự tải file sao lưu report, '' = chưa */

  const pad = (value) => String(value).padStart(2, '0');
  /** @param {Date} date @returns {string} dạng 2026-12 theo giờ máy */
  const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

  function shiftMonth(key, delta) {
    const [year, month] = key.split('-').map(Number);
    return monthKey(new Date(year, month - 1 + delta, 1));
  }

  /** Làm tròn 2 số lẻ. toFixed(6) trước: 0.5 × 1.3 × 0.7 tính ra 0.45499999… phải thành 0.46, không phải 0.45. */
  const roundPoints = (value) => Math.round(Number(value.toFixed(6)) * 100) / 100;
  const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

  const withStaff = (entry, staff) => {
    const { staff: _old, ...rest } = entry;
    return STAFF_ROLES.includes(staff) ? { ...rest, staff } : rest;
  };

  /** title / note / staff trống thì không lưu trường đó (dữ liệu cũ không có vẫn giống hệt). */
  function toEntry({ link, point, at, title, note, staff }) {
    const name = cleanText(title, MAX_TITLE_LENGTH).replace(/\s+/g, ' ');
    const text = cleanText(note, MAX_NOTE_LENGTH);
    return withStaff({ link: link.trim().slice(0, MAX_LINK_LENGTH), point, at, ...(name ? { title: name } : {}), ...(text ? { note: text } : {}) }, staff);
  }

  /** Point tính KPI của 1 dòng: 2 staff = point × multiplier × phần của mình. Không có rule => point gốc. Không làm tròn (cộng xong mới tròn). */
  function entryPoints(entry, rule) {
    if (!entry.staff || !rule) return entry.point;
    return entry.point * rule.multiplier * rule.shares[entry.staff];
  }
  const sumPoints = (entries, rule) => entries.reduce((sum, entry) => sum + entryPoints(entry, rule), 0);

  const isNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const emptyMonth = () => ({ target: 0, workingDays: 0, entries: [], exported: false });

  /** @returns {ReportMonth} */
  function sanitizeMonth(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const entries = (Array.isArray(source.entries) ? source.entries : [])
      .filter(entry => entry && typeof entry.link === 'string' && entry.link.trim() && isNumber(entry.point) && isNumber(entry.at))
      .map(toEntry);
    const numberOr0 = (value) => (isNumber(value) ? value : 0);
    return { target: numberOr0(source.target), workingDays: Math.floor(numberOr0(source.workingDays)), entries, exported: source.exported === true };
  }

  /** Dữ liệu đọc từ máy (có thể hỏng / bản cũ) => Report hợp lệ. @returns {Report} */
  function sanitizeReport(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const pick = (object, accept) => Object.fromEntries(Object.entries(object && typeof object === 'object' ? object : {})
      .filter(([key, value]) => MONTH_PATTERN.test(key) && accept(value)));
    const months = Object.fromEntries(Object.entries(pick(source.months, () => true)).map(([key, value]) => [key, sanitizeMonth(value)]));
    const backupDay = typeof source.backupDay === 'string' ? source.backupDay : '';
    return { months, archived: pick(source.archived, value => typeof value === 'string' && value.length > 0), backupDay };
  }

  const withMonth = (report, key, change) =>
    ({ ...report, months: { ...report.months, [key]: change(report.months[key] || emptyMonth()) } });

  /** @param {{ month: string, link: string, point: number, at: number, title?: string, note?: string, staff?: string }} input */
  function addEntry(report, { month, link, point, at, title, note, staff }) {
    return withMonth(report, month, data => ({ ...data, entries: [...data.entries, toEntry({ link, point, at, title, note, staff })] }));
  }

  /** Sửa point gốc của 1 dòng (theo giờ ghi) khi lỡ chọn sai. Point không hợp lệ => giữ nguyên. */
  const setEntryPoint = (report, { month, at, point }) => (!isNumber(point) ? report : withMonth(report, month, data =>
    ({ ...data, entries: data.entries.map(entry => (entry.at === at ? { ...entry, point } : entry)) })));

  /** Đổi 1 dòng (theo giờ ghi) thành 1 staff ('') / 2 staff mình close / người khác close. */
  const setEntryStaff = (report, { month, at, staff }) => withMonth(report, month, data =>
    ({ ...data, entries: data.entries.map(entry => (entry.at === at ? withStaff(entry, staff) : entry)) }));

  /** Xóa 1 dòng theo giờ ghi (người bấm không ghi được 2 dòng cùng 1 ms). */
  const removeEntry = (report, { month, at }) => withMonth(report, month, data => ({ ...data, entries: data.entries.filter(entry => entry.at !== at) }));
  /** Đổi target và / hoặc số ngày làm của 1 tháng (trường không truyền thì giữ). */
  function setPlan(report, { month, target, workingDays }) {
    const valid = (value, fallback) => (value === undefined ? fallback : isNumber(value) ? value : 0);
    return withMonth(report, month, data => ({ ...data, target: valid(target, data.target), workingDays: Math.floor(valid(workingDays, data.workingDays)) }));
  }
  const markExported = (report, month) => withMonth(report, month, data => ({ ...data, exported: true }));

  /** Cùng link (bỏ khoảng trắng, không phân biệt hoa thường) đã ghi trong tháng chưa. */
  const hasLink = (data, link) => data.entries.some(entry => entry.link.toLowerCase() === link.trim().toLowerCase());

  /**
   * kpiPerDay = target / số ngày làm, làm tròn LÊN như file Excel (250 / 22 = 11.36 → 12). Ngày đã làm = số ngày có ghi ticket.
   * needPerDay = point còn thiếu chia đều cho số ngày làm còn lại (làm tròn lên). Chưa nhập target / số ngày làm => 0.
   * @param {ReportMonth} data
   * @param {TwoStaffRule} [rule]   point dòng 2 staff theo entryPoints
   */
  function summarizeMonth(data, rule) {
    const { target, workingDays } = data;
    const points = roundPoints(sumPoints(data.entries, rule));
    const daysWorked = new Set(data.entries.map(entry => new Date(entry.at).getDate())).size;
    const missing = Math.max(0, target - points);
    const daysLeft = Math.max(0, workingDays - daysWorked);
    return {
      count: data.entries.length, points, target, percent: target ? Math.round(points / target * 100) : 0, missing,
      workingDays, daysWorked, daysLeft,
      kpiPerDay: target && workingDays ? Math.ceil(target / workingDays) : 0,
      needPerDay: missing && daysLeft ? Math.ceil(missing / daysLeft) : 0
    };
  }

  /**
   * Tiến độ 1 ngày (thường là hôm nay). goal = point còn thiếu TÍNH ĐẾN HẾT HÔM TRƯỚC chia đều số ngày làm còn lại KỂ CẢ ngày này
   * (làm tròn lên): ghi ticket trong ngày không làm mục tiêu nhảy (khác needPerDay của tháng). Chưa có target / số ngày làm => goal 0.
   * @param {ReportMonth} data
   * @param {Date} day   ngày cần xem (bên gọi truyền vào: domain không tự lấy giờ)
   * @param {TwoStaffRule} [rule]
   * @returns {{ count: number, points: number, goal: number, missing: number, percent: number }}
   */
  function summarizeDay(data, day, rule) {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    const today = data.entries.filter(entry => entry.at >= start && entry.at < end);
    const before = data.entries.filter(entry => entry.at < start);
    const points = roundPoints(sumPoints(today, rule));
    const pointsBefore = roundPoints(sumPoints(before, rule));
    const daysLeft = Math.max(1, data.workingDays - new Set(before.map(entry => new Date(entry.at).getDate())).size);
    const goal = data.target && data.workingDays ? Math.ceil(Math.max(0, data.target - pointsBefore) / daysLeft) : 0;
    return { count: today.length, points, goal, missing: roundPoints(Math.max(0, goal - points)), percent: goal ? Math.round(points / goal * 100) : 0 };
  }

  /** Tháng (chưa nén) nằm ngoài keepMonths tháng gần nhất tính từ current. */
  function monthsToArchive(report, { current, keepMonths }) {
    const oldestKept = shiftMonth(current, 1 - keepMonths);
    return Object.keys(report.months).filter(key => key < oldestKept);
  }

  /** Tháng đã qua, có dữ liệu, chưa tải HTML: mới nhất trước. */
  const unexportedPastMonths = (report, current) => Object.keys(report.months)
    .filter(key => key < current && !report.months[key].exported && report.months[key].entries.length).sort().reverse();

  /** Thay tháng đang để nguyên bằng bản đã nén. */
  function archiveMonth(report, { month, packed }) {
    const months = { ...report.months };
    delete months[month];
    return { ...report, months, archived: { ...report.archived, [month]: packed } };
  }

  /** Mọi tháng có dữ liệu + tháng hiện tại, mới nhất trước. */
  const listMonths = (report, current) => [...new Set([current, ...Object.keys(report.months), ...Object.keys(report.archived)])].sort().reverse();

  TW.domain.ticketReport = {
    monthKey, shiftMonth, sanitizeReport, sanitizeMonth, emptyMonth, addEntry, removeEntry, setEntryStaff, setEntryPoint, setPlan, markExported, hasLink,
    entryPoints, roundPoints, summarizeMonth, summarizeDay, monthsToArchive, unexportedPastMonths, archiveMonth, listMonths
  };
})(window.TW);
