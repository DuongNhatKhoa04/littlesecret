// src/domain/ticket-report-file.js — File JSON sao lưu Ticket report (tự tải mỗi ngày) và gộp file đó trở lại khi dữ liệu trên máy bị mất.
(function (TW) {
  'use strict';

  const { sanitizeReport, sanitizeMonth } = TW.domain.ticketReport;

  const FORMAT = 'ticket-writer-report';
  const FORMAT_VERSION = 1;
  const pad = (value) => String(value).padStart(2, '0');

  /** @param {Date} date @returns {string} dạng 2026-12-02 theo giờ máy */
  const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

  /** @param {{ report: Report, savedAt: Date }} input  @returns {{ fileName: string, text: string }} */
  function createReportFile({ report, savedAt }) {
    const { months, archived } = report;
    const text = JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, savedAt: savedAt.getTime(), report: { months, archived } }, null, 1);
    return { fileName: `ticket-report-${dayKey(savedAt)}.json`, text };
  }

  /** Không phải file report của Ticket Writer => null. @returns {Report | null} */
  function parseReportFile(raw) {
    if (!raw || raw.format !== FORMAT || !raw.report || typeof raw.report !== 'object') return null;
    return sanitizeReport(raw.report);
  }

  /**
   * Gộp file vào dữ liệu trên máy, không làm mất gì: dòng ticket hợp theo giờ ghi (trùng giờ = cùng dòng),
   * target / số ngày làm giữ của máy nếu đã nhập, tháng đã nén chỉ thêm tháng máy chưa có.
   * Dòng đã có mà trên máy chưa đánh dấu 2 staff, file có => lấy staff của file (chỉ thêm thông tin, không ghi đè cái máy đã chọn).
   * @returns {{ report: Report, added: number, updated: number }}   added = số dòng mới thêm · updated = số dòng nhận staff từ file
   */
  function mergeReports(current, incoming) {
    const months = { ...current.months };
    let added = 0;
    let updated = 0;
    Object.entries(incoming.months).forEach(([key, data]) => {
      if (key in current.archived) return;
      const mine = months[key] || sanitizeMonth(null);
      const byAt = new Map(data.entries.map(entry => [entry.at, entry]));
      const known = new Set(mine.entries.map(entry => entry.at));
      const extra = data.entries.filter(entry => !known.has(entry.at));
      const kept = mine.entries.map(entry => {
        const staff = !entry.staff && byAt.has(entry.at) && byAt.get(entry.at).staff;
        if (!staff) return entry;
        updated += 1;
        return { ...entry, staff };
      });
      added += extra.length;
      months[key] = { ...mine, target: mine.target || data.target, workingDays: mine.workingDays || data.workingDays, entries: [...kept, ...extra].sort((a, b) => a.at - b.at) };
    });
    const archived = { ...current.archived };
    Object.entries(incoming.archived).forEach(([key, packed]) => { if (!(key in archived) && !(key in months)) archived[key] = packed; });
    return { report: { ...current, months, archived }, added, updated };
  }

  TW.domain.ticketReportFile = { dayKey, createReportFile, parseReportFile, mergeReports };
})(window.TW);
