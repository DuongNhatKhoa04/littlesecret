// src/domain/ticket-points.js — Ước tính point cuối tháng từ file CSV xuất từ ticket system: point = số sau # ở cột Type.
// Outcome có quy tắc chia điểm (vd "Completed by 2 staffs #2": × 1.5, Resolved By là mình => 70%, người khác => 60%) => point × hệ số. Outcome lạ khác chưa có quy tắc
// => vẫn cộng point theo Type, liệt kê riêng để tự đối chiếu: tổng chỉ là ước tính.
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

  /** toFixed(6) trước: 0.5 × 1.05 = 0.52499999… vẫn phải tròn thành 0.53. */
  const round2 = (value) => Math.round(Number(value.toFixed(6)) * 100) / 100;
  const sum = (items, field = 'point') => round2(items.reduce((total, item) => total + item[field], 0));

  /** "Ryan Duong (Tech)" / " ryan  duong " => "ryan duong": bỏ phần trong ngoặc, khoảng trắng thừa, hoa thường. */
  const techKey = (name) => name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

  /**
   * Case chia điểm theo Outcome: quy tắc đầu tiên có chữ match (không phân biệt hoa thường) nằm trong Outcome.
   * Resolved By trùng tên tech => close (closeShare), khác / chưa nhập tên => help (helpShare). null = không có quy tắc.
   * @returns {{ share: number, role: 'close'|'help' } | null}
   */
  function shareOf({ outcome, resolvedBy, techName }, rules) {
    const rule = (rules || []).find(item => outcome.toLowerCase().includes(item.match.toLowerCase()));
    if (!rule) return null;
    const role = techName && techKey(resolvedBy) === techKey(techName) ? 'close' : 'help';
    return { role, share: round2(rule.multiplier * (role === 'close' ? rule.closeShare : rule.helpShare)) };
  }

  function groupByType(tickets) {
    const groups = new Map();
    tickets.forEach(ticket => {
      const group = groups.get(ticket.type) || { type: ticket.type, point: ticket.typePoint, count: 0, total: 0 };
      group.count += 1;
      group.total = round2(group.total + ticket.point);
      groups.set(ticket.type, group);
    });
    return [...groups.values()].sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
  }

  function groupByPoint(tickets) {
    const counts = new Map();
    tickets.forEach(ticket => counts.set(ticket.point, (counts.get(ticket.point) || 0) + 1));
    return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([point, count]) => ({ point, count, total: round2(point * count) }));
  }

  /**
   * Tổng kết 1 tháng. shared = case chia điểm theo Outcome (đã nhân hệ số); special = Outcome khác chưa có quy tắc (cộng đủ point Type,
   * nên tổng chỉ là ước tính) + tổng nếu bỏ hẳn nhóm này.
   */
  function summarizeMonth(month, tickets, normalOutcome) {
    const pointed = tickets.filter(ticket => ticket.point !== null);
    const shared = pointed.filter(ticket => ticket.share !== null);
    const special = pointed.filter(ticket => ticket.share === null && ticket.outcome !== normalOutcome);
    const total = sum(pointed);
    return {
      month, tickets: tickets.length, total, byPoint: groupByPoint(pointed), byType: groupByType(pointed),
      shared: { count: shared.length, closed: shared.filter(ticket => ticket.role === 'close').length, typeTotal: sum(shared, 'typePoint'), total: sum(shared), items: shared },
      special: { count: special.length, total: sum(special), withoutTotal: round2(total - sum(special)), items: special },
      noPoint: tickets.filter(ticket => ticket.point === null)
    };
  }

  /**
   * @param {{ rows: string[][], config: { columns: object, normalOutcome: string, outcomeShares?: object[] }, techName?: string }} input
   *   columns: { id, name, type, outcome, resolvedAt, resolvedBy } = tên cột trong file · outcomeShares: { match, multiplier, closeShare, helpShare }
   *   techName: tên tech đang dùng (như cột Resolved By, vd Ryan Duong); trống => case chia điểm tính như người khác close
   * @returns {{ months: object[] } | { error: 'noHeader' | 'noTickets' }}   months: mới nhất trước
   */
  function estimatePoints({ rows, config, techName = '' }) {
    const header = findHeader(rows, config.columns);
    if (!header) return { error: 'noHeader' };
    const cell = (row, key) => (row[header.at[key]] || '').trim();
    const tickets = rows.slice(header.index + 1).filter(row => row.length > 1 && cell(row, 'type')).map(row => {
      const typePoint = pointOf(cell(row, 'type'));
      const resolvedBy = cell(row, 'resolvedBy');
      const split = shareOf({ outcome: cell(row, 'outcome'), resolvedBy, techName }, config.outcomeShares);
      const share = split ? split.share : null;
      return {
        id: cell(row, 'id'), name: cell(row, 'name'), type: cell(row, 'type'), outcome: cell(row, 'outcome'), month: monthOf(cell(row, 'resolvedAt')),
        resolvedBy, role: split ? split.role : null, typePoint, share, point: typePoint === null ? null : Number((typePoint * (share === null ? 1 : share)).toFixed(6))
      };
    });
    if (!tickets.length) return { error: 'noTickets' };
    const months = [...new Set(tickets.map(ticket => ticket.month))].sort().reverse();
    return { months: months.map(month => summarizeMonth(month, tickets.filter(ticket => ticket.month === month), config.normalOutcome)) };
  }

  TW.domain.ticketPoints = { estimatePoints, pointOf, monthOf, techKey };
})(window.TW);
