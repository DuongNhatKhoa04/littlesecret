// src/domain/ticket-points.js — Ước tính point cuối tháng từ file CSV xuất từ ticket system: point = số sau # ở cột Type.
// Chỉ là ước tính: Outcome khác bình thường (vd "Completed by 2 staffs #2") có cách tính riêng => liệt kê riêng để tự đối chiếu.
(function (TW) {
  'use strict';

  const POINT_AFTER_HASH = /#\s*(\d+(?:\.\d+)?)\s*$/;
  const TRAILING_NUMBER = /\s(\d+(?:\.\d+)?)\s*$/;    // gõ thiếu # (vd "Setup Dual Pricing 0.5") vẫn lấy được
  const US_DATE = /^(\d{1,2})\/\d{1,2}\/(\d{4})/;      // 11/6/2026 10:42 AM
  const UNKNOWN_MONTH = '';

  /** @param {string} type @returns {number | null}   null = Type không có point */
  function pointOf(type) {
    const match = type.match(POINT_AFTER_HASH) || type.match(TRAILING_NUMBER);
    return match ? Number(match[1]) : null;
  }

  /** "11/6/2026 10:42 AM" => "2026-11"; không đọc được => '' (nhóm Không rõ tháng). */
  function monthOf(date) {
    const match = date.trim().match(US_DATE);
    return match ? `${match[2]}-${match[1].padStart(2, '0')}` : UNKNOWN_MONTH;
  }

  /** File xuất có vài dòng tiêu đề trước dòng tên cột: tìm dòng có đủ mọi cột cần. */
  function findHeader(rows, columns) {
    const index = rows.findIndex(row => Object.values(columns).every(name => row.includes(name)));
    return index < 0 ? null : { index, at: Object.fromEntries(Object.entries(columns).map(([key, name]) => [key, rows[index].indexOf(name)])) };
  }

  const sum = (items) => Math.round(items.reduce((total, item) => total + item.point, 0) * 100) / 100;

  function groupByType(tickets) {
    const groups = new Map();
    tickets.forEach(ticket => {
      const group = groups.get(ticket.type) || { type: ticket.type, point: ticket.point, count: 0, total: 0 };
      group.count += 1;
      group.total = Math.round((group.total + ticket.point) * 100) / 100;
      groups.set(ticket.type, group);
    });
    return [...groups.values()].sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
  }

  function groupByPoint(tickets) {
    const counts = new Map();
    tickets.forEach(ticket => counts.set(ticket.point, (counts.get(ticket.point) || 0) + 1));
    return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([point, count]) => ({ point, count, total: Math.round(point * count * 100) / 100 }));
  }

  /** Tổng kết 1 tháng: tổng ước tính gồm cả case Outcome khác; special = riêng nhóm đó để đối chiếu. */
  function summarizeMonth(month, tickets, normalOutcome) {
    const pointed = tickets.filter(ticket => ticket.point !== null);
    const special = pointed.filter(ticket => ticket.outcome !== normalOutcome);
    const total = sum(pointed);
    return {
      month, tickets: tickets.length, total, byPoint: groupByPoint(pointed), byType: groupByType(pointed),
      special: { count: special.length, total: sum(special), withoutTotal: Math.round((total - sum(special)) * 100) / 100, items: special },
      noPoint: tickets.filter(ticket => ticket.point === null)
    };
  }

  /**
   * @param {{ rows: string[][], config: { columns: object, normalOutcome: string } }} input
   *   columns: { id, name, type, outcome, resolvedAt } = tên cột trong file
   * @returns {{ months: object[] } | { error: 'noHeader' | 'noTickets' }}   months: mới nhất trước
   */
  function estimatePoints({ rows, config }) {
    const header = findHeader(rows, config.columns);
    if (!header) return { error: 'noHeader' };
    const cell = (row, key) => (row[header.at[key]] || '').trim();
    const tickets = rows.slice(header.index + 1).filter(row => row.length > 1 && cell(row, 'type')).map(row => ({
      id: cell(row, 'id'), name: cell(row, 'name'), type: cell(row, 'type'), outcome: cell(row, 'outcome'),
      point: pointOf(cell(row, 'type')), month: monthOf(cell(row, 'resolvedAt'))
    }));
    if (!tickets.length) return { error: 'noTickets' };
    const months = [...new Set(tickets.map(ticket => ticket.month))].sort().reverse();
    return { months: months.map(month => summarizeMonth(month, tickets.filter(ticket => ticket.month === month), config.normalOutcome)) };
  }

  TW.domain.ticketPoints = { estimatePoints, pointOf, monthOf };
})(window.TW);
