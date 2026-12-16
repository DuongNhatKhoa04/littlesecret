// src/ui/report-row.js — 1 dòng ticket trong hộp Ticket report (bản cá nhân): tên / link, note, chọn 1 staff / 2 staff, sửa point gốc, point tính, nút xóa.
(function (TW) {
  'use strict';

  const { el, button } = TW.ui.dom;
  const { entryPoints } = TW.domain.ticketReport;
  const { formatPoints, isSafeLink } = TW.domain.ticketReportHtml;

  const pad = (value) => String(value).padStart(2, '0');

  /** @param {Array<{ value: string, label: string }>} options */
  function picker({ className, ariaLabel, title, options, value, onChange }) {
    const select = el('select', className);
    select.setAttribute('aria-label', ariaLabel);
    if (title) select.title = title;
    options.forEach(option => { const node = el('option', '', option.label); node.value = option.value; select.append(node); });
    select.value = value;
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  /**
   * @param {{ reportService: object, points: number[], twoStaff: object, onChange: () => void }} deps   onChange: vẽ lại sau khi sửa dòng
   * @returns {(month: string, entry: ReportEntry, editable: boolean) => HTMLElement}
   */
  function createReportRow({ reportService, points, twoStaff, onChange }) {
    const staffOptions = Object.entries(twoStaff.labels).map(([value, label]) => ({ value, label }));

    /** Đổi 1 staff / 2 staff ngay trên dòng (vd nhập file cũ chưa đánh dấu). Tháng đã nén: chỉ chữ. */
    function staffCell(month, entry, editable) {
      const current = entry.staff || '';
      if (!editable) return el('span', 'status', current ? twoStaff.labels[current] : '');
      return picker({ className: 'report-staff-pick', ariaLabel: 'Số staff', options: staffOptions, value: current,
        onChange: (staff) => { reportService.setStaff(month, entry.at, staff); onChange(); } });
    }

    /** Sửa point gốc khi lỡ chọn sai. Point gốc ngoài thang nút (vd nhập từ file) vẫn hiện được. Tháng đã nén: không có ô. */
    function pointCell(month, entry, editable) {
      if (!editable) return null;
      const scale = points.includes(entry.point) ? points : [...points, entry.point].sort((a, b) => a - b);
      return picker({ className: 'report-point-pick', ariaLabel: 'Point gốc', title: 'Point gốc (sửa nếu lỡ chọn sai)',
        options: scale.map(point => ({ value: String(point), label: formatPoints(point) })), value: String(entry.point),
        onChange: (point) => { reportService.setPoint(month, entry.at, Number(point)); onChange(); } });
    }

    function totalCell(entry) {
      const total = el('b', '', formatPoints(entryPoints(entry, twoStaff)));
      if (entry.staff) total.title = `${formatPoints(entry.point)} × ${twoStaff.multiplier} × ${Math.round(twoStaff.shares[entry.staff] * 100)}%`;
      return total;
    }

    function textCell(entry) {
      const anchor = el('a', '', entry.title || entry.link);
      if (isSafeLink(entry.link)) Object.assign(anchor, { href: entry.link, target: '_blank', rel: 'noopener noreferrer', title: entry.link });
      const text = el('div', 'report-text');
      text.append(anchor);
      if (entry.note) text.append(el('div', 'report-note', entry.note));
      return text;
    }

    return function entryRow(month, entry, editable) {
      const at = new Date(entry.at);
      const row = el('div', 'report-row');
      const when = el('span', 'status', `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`);
      row.append(...[when, textCell(entry), staffCell(month, entry, editable), pointCell(month, entry, editable), totalCell(entry)].filter(Boolean));
      if (editable) {
        row.append(button('del', '×', { title: 'Xóa dòng này', onClick: () => {
          if (confirm(`Xóa ${entry.title || entry.link}?`)) { reportService.remove(month, entry.at); onChange(); }
        } }));
      }
      return row;
    };
  }

  TW.ui.reportRow = { createReportRow };
})(window.TW);
