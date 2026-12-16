// src/domain/ticket-report-html.js — File HTML report 1 tháng (mở bằng trình duyệt, không cần app): tổng, % target, point theo ngày, danh sách ticket.
(function (TW) {
  'use strict';

  const { summarizeMonth, entryPoints, roundPoints } = TW.domain.ticketReport;

  const SAFE_LINK = /^https?:\/\//i;   // link khác (vd javascript:) chỉ in chữ, không thành link bấm được
  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, char => ESCAPES[char]);
  const pad = (value) => String(value).padStart(2, '0');
  const formatPoints = (value) => String(roundPoints(value));

  const STYLE = `body{font:14px/1.5 system-ui,"Segoe UI",sans-serif;margin:24px auto;max-width:900px;padding:0 16px;color:#1b2430}
h1{margin:0 0 16px}.cards{display:flex;gap:12px;flex-wrap:wrap}.card{flex:1;min-width:140px;padding:12px 16px;border:1px solid #d9dee5;border-radius:10px}
.card b{display:block;font-size:24px}.card span{color:#5b6573}.bar{height:12px;background:#e8ebf0;border-radius:6px;margin:16px 0;overflow:hidden}
.bar i{display:block;height:100%;background:#7c5cff}.days{display:flex;align-items:flex-end;gap:3px;height:140px;margin:8px 0 4px;border-bottom:1px solid #d9dee5}
.days div{flex:1;background:#b9a6ff;border-radius:3px 3px 0 0;min-height:1px}.labels{display:flex;gap:3px;font-size:11px;color:#5b6573}.labels span{flex:1;text-align:center}
table{width:100%;border-collapse:collapse;margin-top:16px}td,th{padding:6px 8px;border-bottom:1px solid #e8ebf0;text-align:left}td a{overflow-wrap:anywhere}.note{color:#5b6573;white-space:pre-wrap;margin-top:2px}`;

  function dailyPoints(data, daysInMonth, rule) {
    const days = Array(daysInMonth).fill(0);
    data.entries.forEach(entry => { days[new Date(entry.at).getDate() - 1] += entryPoints(entry, rule); });
    return days;
  }

  const isSafeLink = (link) => SAFE_LINK.test(link);

  /** Có tên (title) thì hiện tên, link nằm trong href như ô hyperlink của Excel. */
  function linkCell({ link, title }) {
    const text = escapeHtml(title || link);
    return isSafeLink(link) ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
  }

  /** Dòng 2 staff: point tính + dưới ghi `2 staff · … (point gốc × 1.3 × 70%)`. */
  function pointCell(entry, rule) {
    if (!entry.staff || !rule) return formatPoints(entry.point);
    const detail = `${rule.labels[entry.staff]} (${formatPoints(entry.point)} × ${rule.multiplier} × ${Math.round(rule.shares[entry.staff] * 100)}%)`;
    return `${formatPoints(entryPoints(entry, rule))}<div class="note">${escapeHtml(detail)}</div>`;
  }

  const entryRow = (rule) => (entry, index) => {
    const at = new Date(entry.at);
    const when = `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
    return `<tr><td>${index + 1}</td><td>${when}</td><td>${linkCell(entry)}${entry.note ? `<div class="note">${escapeHtml(entry.note)}</div>` : ''}</td><td>${pointCell(entry, rule)}</td></tr>`;
  };

  /**
   * @param {{ month: string, data: ReportMonth, twoStaff?: TwoStaffRule & { labels: Object<string, string> } }} input   month dạng 2026-12
   * @returns {{ fileName: string, html: string }}
   */
  function buildReportHtml({ month, data, twoStaff }) {
    const { count, points, target, percent, workingDays, daysWorked, kpiPerDay } = summarizeMonth(data, twoStaff);
    const [year, monthNumber] = month.split('-').map(Number);
    const days = dailyPoints(data, new Date(year, monthNumber, 0).getDate(), twoStaff);
    const maxDay = Math.max(1, ...days);
    const entries = [...data.entries].sort((a, b) => a.at - b.at);
    const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Ticket report ${month}</title><style>${STYLE}</style></head><body>
<h1>Ticket report ${pad(monthNumber)}/${year}</h1>
<div class="cards"><div class="card"><b>${count}</b><span>ticket</span></div><div class="card"><b>${formatPoints(points)}</b><span>point</span></div>
<div class="card"><b>${target ? formatPoints(target) : '—'}</b><span>target</span></div><div class="card"><b>${target ? percent + '%' : '—'}</b><span>đạt target</span></div>
<div class="card"><b>${kpiPerDay || '—'}</b><span>KPI point / ngày</span></div><div class="card"><b>${daysWorked}${workingDays ? '/' + workingDays : ''}</b><span>ngày đã làm</span></div></div>
<div class="bar"><i style="width:${Math.min(100, percent)}%"></i></div>
<h2>Point theo ngày</h2>
<div class="days">${days.map((value, day) => `<div style="height:${value / maxDay * 100}%" title="Ngày ${day + 1}: ${formatPoints(value)} point"></div>`).join('')}</div>
<div class="labels">${days.map((_, day) => `<span>${day + 1}</span>`).join('')}</div>
<h2>Ticket</h2>
<table><thead><tr><th>#</th><th>Ngày giờ</th><th>Ticket / Note</th><th>Point</th></tr></thead><tbody>${entries.map(entryRow(twoStaff)).join('')}</tbody></table>
</body></html>`;
    return { fileName: `ticket-report-${month}.html`, html };
  }

  TW.domain.ticketReportHtml = { buildReportHtml, formatPoints, isSafeLink };
})(window.TW);
