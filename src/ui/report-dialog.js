// src/ui/report-dialog.js — Hộp Ticket report (bản cá nhân): dán link → chọn point là lưu (Alt+1…), target từng tháng, danh sách, tải HTML.
(function (TW) {
  'use strict';

  const { $, el, button, flash } = TW.ui.dom;
  const { summarizeMonth } = TW.domain.ticketReport;
  const { formatPoints, isSafeLink } = TW.domain.ticketReportHtml;

  const pad = (value) => String(value).padStart(2, '0');
  const MESSAGES = {
    empty: 'Dán link ticket trước.',
    unsaved: 'Đã ghi nhưng KHÔNG lưu được xuống máy (bộ nhớ đầy / bị chặn): tải report HTML ngay để giữ số liệu.',
    duplicate: (link) => `Link này đã ghi trong tháng:\n${link}\nVẫn ghi thêm 1 lần nữa?`,
    badArchive: 'Không đọc được dữ liệu đã nén của tháng này.'
  };

  /** @param {{ reportService: object, points: number[], openKey: string }} deps */
  function createReportDialog({ reportService, points, openKey }) {
    const dialog = $('#reportDlg');
    const link = $('#reportLink');
    const monthSelect = $('#reportMonth');
    const target = $('#reportTarget');
    let shownMonth = reportService.current();

    points.forEach((point, index) => $('#reportPoints').append(button('', formatPoints(point), {
      title: `Lưu với ${formatPoints(point)} point (Alt+${index + 1})`, onClick: () => save(point)
    })));

    function save(point, allowDuplicate = false) {
      const result = reportService.add({ link: link.value, point, allowDuplicate });
      if (result === 'duplicate') { if (confirm(MESSAGES.duplicate(link.value.trim()))) save(point, true); return; }
      if (result === 'empty') { alert(MESSAGES.empty); link.focus(); return; }
      if (result === 'unsaved') alert(MESSAGES.unsaved);
      link.value = '';
      link.focus();
      flash($('#reportStatus'), `Đã ghi ${formatPoints(point)} point ✓`);
      shownMonth = reportService.current();
      render();
    }

    function entryRow(month, entry, editable) {
      const at = new Date(entry.at);
      const row = el('div', 'report-row');
      const anchor = el('a', '', entry.link);
      if (isSafeLink(entry.link)) Object.assign(anchor, { href: entry.link, target: '_blank', rel: 'noopener noreferrer' });
      row.append(el('span', 'status', `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`), anchor, el('b', '', formatPoints(entry.point)));
      if (editable) row.append(button('del', '×', { title: 'Xóa dòng này', onClick: () => { if (confirm(`Xóa ${entry.link}?`)) { reportService.remove(month, entry.at); render(); } } }));
      return row;
    }

    async function render() {
      monthSelect.replaceChildren(...reportService.months().map(month => {
        const option = el('option', '', month + (reportService.isArchived(month) ? ' (đã nén)' : ''));
        option.value = month;
        return option;
      }));
      monthSelect.value = shownMonth;
      const month = shownMonth;
      const result = await reportService.readMonth(month);
      if (month !== shownMonth) return;   // đã đổi tháng trong lúc giải nén
      const list = $('#reportList');
      if (!result) { list.replaceChildren(el('p', 'empty', MESSAGES.badArchive)); return; }
      const { count, points: total, target: goal, percent } = summarizeMonth(result.data);
      if (document.activeElement !== target) target.value = goal || '';
      target.disabled = result.archived;
      $('#reportSummary').textContent = `${count} ticket · ${formatPoints(total)} point` + (goal ? ` · ${percent}% target` : '');
      $('#reportProgress').value = Math.min(100, percent);
      const editable = !result.archived;
      const rows = [...result.data.entries].sort((a, b) => b.at - a.at).map(entry => entryRow(month, entry, editable));
      list.replaceChildren(...(rows.length ? rows : [el('p', 'empty', 'Chưa có ticket nào trong tháng này.')]));
    }

    function open() {
      shownMonth = reportService.current();
      if (!dialog.open) dialog.showModal();
      render();
      link.focus();
    }

    monthSelect.addEventListener('change', () => { shownMonth = monthSelect.value; render(); });
    target.addEventListener('change', () => { reportService.setTarget(shownMonth, Number(target.value) || 0); render(); });
    // Alt+số trong hộp = chọn point; chặn không cho lan ra Alt+1…4 (copy) của trang.
    dialog.addEventListener('keydown', (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const point = points[Number(event.key) - 1];
      if (point === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      save(point);
    });
    document.addEventListener('keydown', (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.key.toLowerCase() !== openKey) return;
      event.preventDefault();
      open();
    });
    $('#reportBtn').addEventListener('click', open);
    $('#reportClose').addEventListener('click', () => dialog.close());
    $('#reportHtml').addEventListener('click', async () => {
      if (await reportService.downloadHtml(shownMonth)) flash($('#reportHtml'), 'Đã tải ✓'); else alert(MESSAGES.badArchive);
    });

    return { open };
  }

  TW.ui.reportDialog = { createReportDialog };
})(window.TW);
