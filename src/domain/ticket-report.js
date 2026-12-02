// src/domain/ticket-report.js — Ticket report cá nhân: mỗi tháng 1 target + danh sách ticket (link, point, giờ ghi). Hàm thuần, trả object mới.
(function (TW) {
  'use strict';

  const MONTH_PATTERN = /^\d{4}-\d{2}$/;
  const MAX_LINK_LENGTH = 500;

  /** @typedef {{ link: string, point: number, at: number }} ReportEntry */
  /** @typedef {{ target: number, entries: ReportEntry[], exported: boolean }} ReportMonth   exported = đã tự tải file HTML khi hết tháng */
  /** @typedef {{ months: Object<string, ReportMonth>, archived: Object<string, string> }} Report   archived: tháng cũ đã nén (chuỗi gzip base64) */

  const pad = (value) => String(value).padStart(2, '0');
  /** @param {Date} date @returns {string} dạng 2026-12 theo giờ máy */
  const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

  function shiftMonth(key, delta) {
    const [year, month] = key.split('-').map(Number);
    return monthKey(new Date(year, month - 1 + delta, 1));
  }

  const isNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const emptyMonth = () => ({ target: 0, entries: [], exported: false });

  /** @returns {ReportMonth} */
  function sanitizeMonth(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const entries = (Array.isArray(source.entries) ? source.entries : [])
      .filter(entry => entry && typeof entry.link === 'string' && entry.link.trim() && isNumber(entry.point) && isNumber(entry.at))
      .map(({ link, point, at }) => ({ link: link.trim().slice(0, MAX_LINK_LENGTH), point, at }));
    return { target: isNumber(source.target) ? source.target : 0, entries, exported: source.exported === true };
  }

  /** Dữ liệu đọc từ máy (có thể hỏng / bản cũ) => Report hợp lệ. @returns {Report} */
  function sanitizeReport(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const pick = (object, accept) => Object.fromEntries(Object.entries(object && typeof object === 'object' ? object : {})
      .filter(([key, value]) => MONTH_PATTERN.test(key) && accept(value)));
    const months = Object.fromEntries(Object.entries(pick(source.months, () => true)).map(([key, value]) => [key, sanitizeMonth(value)]));
    return { months, archived: pick(source.archived, value => typeof value === 'string' && value.length > 0) };
  }

  const withMonth = (report, key, change) =>
    ({ ...report, months: { ...report.months, [key]: change(report.months[key] || emptyMonth()) } });

  /** @param {{ month: string, link: string, point: number, at: number }} input */
  function addEntry(report, { month, link, point, at }) {
    return withMonth(report, month, data => ({ ...data, entries: [...data.entries, { link: link.trim().slice(0, MAX_LINK_LENGTH), point, at }] }));
  }

  /** Xóa 1 dòng theo giờ ghi (người bấm không ghi được 2 dòng cùng 1 ms). */
  const removeEntry = (report, { month, at }) => withMonth(report, month, data => ({ ...data, entries: data.entries.filter(entry => entry.at !== at) }));
  const setTarget = (report, { month, target }) => withMonth(report, month, data => ({ ...data, target: isNumber(target) ? target : 0 }));
  const markExported = (report, month) => withMonth(report, month, data => ({ ...data, exported: true }));

  /** Cùng link (bỏ khoảng trắng, không phân biệt hoa thường) đã ghi trong tháng chưa. */
  const hasLink = (data, link) => data.entries.some(entry => entry.link.toLowerCase() === link.trim().toLowerCase());

  /** @param {ReportMonth} data */
  function summarizeMonth(data) {
    const points = data.entries.reduce((sum, entry) => sum + entry.point, 0);
    return { count: data.entries.length, points, target: data.target, percent: data.target ? Math.round(points / data.target * 100) : 0 };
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
    return { months, archived: { ...report.archived, [month]: packed } };
  }

  /** Mọi tháng có dữ liệu + tháng hiện tại, mới nhất trước. */
  const listMonths = (report, current) => [...new Set([current, ...Object.keys(report.months), ...Object.keys(report.archived)])].sort().reverse();

  TW.domain.ticketReport = {
    monthKey, shiftMonth, sanitizeReport, sanitizeMonth, emptyMonth, addEntry, removeEntry, setTarget, markExported, hasLink,
    summarizeMonth, monthsToArchive, unexportedPastMonths, archiveMonth, listMonths
  };
})(window.TW);
