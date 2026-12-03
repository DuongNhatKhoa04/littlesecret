// src/domain/ticket-report-file.js — File JSON sao lưu Ticket report (tự tải mỗi ngày) và gộp file đó trở lại khi dữ liệu trên máy bị mất.
(function (TW) {
  'use strict';

  const { sanitizeReport, sanitizeMonth, wallDate } = TW.domain.ticketReport;

  const FORMAT = 'ticket-writer-report';
  const FORMAT_VERSION = 1;
  const pad = (value) => String(value).padStart(2, '0');

  /** @param {Date} date @returns {string} dạng 2026-12-02 theo giờ máy */
  const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

  /** @param {{ report: Report, savedAt: Date, zone?: number }} input  zone: tên file theo ngày của múi này  @returns {{ fileName: string, text: string }} */
  function createReportFile({ report, savedAt, zone }) {
    const { months, archived } = report;
    const text = JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, savedAt: savedAt.getTime(), report: { months, archived } }, null, 1);
    return { fileName: `ticket-report-${dayKey(wallDate(savedAt.getTime(), zone))}.json`, text };
  }

  /** Không phải file report của Ticket Writer => null. @returns {Report | null} */
  function parseReportFile(raw) {
    if (!raw || raw.format !== FORMAT || !raw.report || typeof raw.report !== 'object') return null;
    return sanitizeReport(raw.report);
  }

  /**
   * Gộp file vào dữ liệu trên máy, không làm mất gì: dòng ticket hợp theo giờ ghi (trùng giờ = cùng dòng),
   * target / số ngày làm giữ của máy nếu đã nhập, tháng đã nén chỉ thêm tháng máy chưa có.
   * @returns {{ report: Report, added: number }}   added = số dòng ticket mới thêm vào
   */
  function mergeReports(current, incoming) {
    const months = { ...current.months };
    let added = 0;
    Object.entries(incoming.months).forEach(([key, data]) => {
      if (key in current.archived) return;
      const mine = months[key] || sanitizeMonth(null);
      const known = new Set(mine.entries.map(entry => entry.at));
      const extra = data.entries.filter(entry => !known.has(entry.at));
      added += extra.length;
      months[key] = { ...mine, target: mine.target || data.target, workingDays: mine.workingDays || data.workingDays, entries: [...mine.entries, ...extra].sort((a, b) => a.at - b.at) };
    });
    const archived = { ...current.archived };
    Object.entries(incoming.archived).forEach(([key, packed]) => { if (!(key in archived) && !(key in months)) archived[key] = packed; });
    return { report: { ...current, months, archived }, added };
  }

  TW.domain.ticketReportFile = { dayKey, createReportFile, parseReportFile, mergeReports };
})(window.TW);
