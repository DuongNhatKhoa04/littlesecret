// src/ui/report-dialog.js — Hộp Ticket report (bản cá nhân): dán link → chọn point là lưu (Alt+1…), target từng tháng, danh sách, tải HTML.
(function (TW) {
  'use strict';

  const { $, el, button, flash, segmented } = TW.ui.dom;
  const { summarizeMonth, summarizeDay, entryPoints } = TW.domain.ticketReport;
  const { formatPoints, isSafeLink } = TW.domain.ticketReportHtml;

  const pad = (value) => String(value).padStart(2, '0');
  const MESSAGES = {
    empty: 'Dán link ticket trước.',
    unsaved: 'Đã ghi nhưng KHÔNG lưu được trong trình duyệt (bộ nhớ đầy / bị chặn). Đã tải file ticket-report-….json: giữ file này, sau đó Nhập file report để nạp lại.',
    badFile: 'File không phải file report của Ticket Writer (ticket-report-YYYY-MM-DD.json).',
    imported: ({ added, updated, saved }) => `Đã nhập: thêm ${added} ticket.` + (updated ? ` Đánh dấu 2 staff ${updated} ticket.` : '') + (saved ? '' : '\nKHÔNG lưu được trong trình duyệt (bộ nhớ đầy / bị chặn).'),
    duplicate: (link) => `Link này đã ghi trong tháng:\n${link}\nVẫn ghi thêm 1 lần nữa?`,
    badArchive: 'Không đọc được dữ liệu đã nén của tháng này.'
  };

  /** @param {{ reportService: object, points: number[], openKey: string, twoStaff: object }} deps */
  function createReportDialog({ reportService, points, openKey, twoStaff }) {
    const dialog = $('#reportDlg');
    const link = $('#reportLink');
    const note = $('#reportNote');
    const titleLine = $('#reportTitle');
    let pastedTitle = '';   // tiêu đề trang đi kèm link khi dán (copy từ thanh địa chỉ Chrome / Edge)
    let staff = '';         // ticket sắp lưu: '' = 1 staff, close / help = 2 staff; lưu xong về 1 staff
    const staffOptions = Object.entries(twoStaff.labels).map(([id, label]) => ({ id, label }));

    function renderStaff() {
      $('#reportStaff').replaceChildren(segmented({ options: staffOptions, value: staff, ariaLabel: 'Số staff của ticket sắp lưu',
        onSelect: (id) => { staff = id; renderStaff(); link.focus(); } }));
    }

    function setTitle(text) {
      pastedTitle = text;
      titleLine.textContent = text ? `Tên: ${text}` : '';
      titleLine.hidden = !text;
    }

    /**
     * Copy link ở thanh địa chỉ, Chrome / Edge gửi kèm HTML <a href="link">tiêu đề trang</a> (Excel / Sheets nhờ đó hiện tên tiệm).
     * Lấy link http(s) đầu tiên + chữ của nó. Không có HTML (gõ tay, copy chữ thường) thì để trình duyệt dán như cũ.
     */
    function pasteLink(event) {
      const html = event.clipboardData && event.clipboardData.getData('text/html');
      const anchor = html && [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href]')].find(node => isSafeLink(node.href));
      if (!anchor) { setTitle(''); return; }
      event.preventDefault();
      link.value = anchor.href;
      const text = anchor.textContent.trim();
      setTitle(text === anchor.href ? '' : text);
    }
    const monthSelect = $('#reportMonth');
    const target = $('#reportTarget');
    const workingDays = $('#reportDays');
    let shownMonth = reportService.current();

    points.forEach((point, index) => $('#reportPoints').append(button('', formatPoints(point), {
      title: `Lưu với ${formatPoints(point)} point (Alt+${index + 1})`, onClick: () => save(point)
    })));

    function save(point, allowDuplicate = false) {
      const result = reportService.add({ link: link.value, point, title: pastedTitle, note: note.value, staff, allowDuplicate });
      if (result === 'duplicate') { if (confirm(MESSAGES.duplicate(link.value.trim()))) save(point, true); return; }
      if (result === 'empty') { alert(MESSAGES.empty); link.focus(); return; }
      if (result === 'unsaved') alert(MESSAGES.unsaved);
      link.value = '';
      note.value = '';
      setTitle('');
      const saved = formatPoints(entryPoints({ point, staff }, twoStaff));
      staff = '';
      renderStaff();
      link.focus();
      flash($('#reportStatus'), `Đã ghi ${saved} point ✓`);
      shownMonth = reportService.current();
      render();
    }

    /** Đổi 1 staff / 2 staff ngay trên dòng (vd nhập file cũ chưa đánh dấu). Tháng đã nén: chỉ chữ. */
    function staffCell(month, entry, editable) {
      const current = entry.staff || '';
      if (!editable) return el('span', 'status', current ? twoStaff.labels[current] : '');
      const select = el('select', 'report-staff-pick');
      select.setAttribute('aria-label', 'Số staff');
      staffOptions.forEach(({ id, label }) => { const option = el('option', '', label); option.value = id; select.append(option); });
      select.value = current;
      select.addEventListener('change', () => { reportService.setStaff(month, entry.at, select.value); render(); });
      return select;
    }

    function entryRow(month, entry, editable) {
      const at = new Date(entry.at);
      const row = el('div', 'report-row');
      const anchor = el('a', '', entry.title || entry.link);
      if (isSafeLink(entry.link)) Object.assign(anchor, { href: entry.link, target: '_blank', rel: 'noopener noreferrer', title: entry.link });
      const text = el('div', 'report-text');
      text.append(anchor);
      if (entry.note) text.append(el('div', 'report-note', entry.note));
      const total = el('b', '', formatPoints(entryPoints(entry, twoStaff)));
      if (entry.staff) total.title = `${formatPoints(entry.point)} × ${twoStaff.multiplier} × ${Math.round(twoStaff.shares[entry.staff] * 100)}%`;
      row.append(el('span', 'status', `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`), text, staffCell(month, entry, editable), total);
      if (editable) row.append(button('del', '×', { title: 'Xóa dòng này', onClick: () => { if (confirm(`Xóa ${entry.title || entry.link}?`)) { reportService.remove(month, entry.at); render(); } } }));
      return row;
    }

    /** Dòng KPI: cần target + số ngày làm mới tính được. */
    function kpiText({ target: goal, workingDays: days, kpiPerDay, missing, daysWorked, daysLeft, needPerDay }) {
      if (!goal || !days) return 'Nhập Target tháng và Số ngày làm để xem KPI / ngày và số point còn thiếu.';
      const head = `KPI ${kpiPerDay} point / ngày · đã làm ${daysWorked}/${days} ngày · `;
      if (!missing) return head + 'đã đạt target ✓';
      return head + `còn thiếu ${formatPoints(missing)} point` +
        (daysLeft ? ` · còn ${daysLeft} ngày → cần ${needPerDay} point / ngày` : ' · hết ngày làm theo số đã nhập');
    }

    /** Dòng Hôm nay: chỉ khi đang xem tháng hiện tại; mục tiêu ngày cần target + số ngày làm. */
    function renderToday(data, visible) {
      const line = $('#reportToday');
      const bar = $('#reportTodayProgress');
      line.hidden = bar.hidden = !visible;
      if (!visible) return;
      const now = new Date();
      const day = summarizeDay(data, now, twoStaff);
      const head = `Hôm nay ${pad(now.getDate())}/${pad(now.getMonth() + 1)}: ${day.count} ticket · `;
      if (!day.goal) {
        line.textContent = head + `${formatPoints(day.points)} point (nhập Target tháng + Số ngày làm để có mục tiêu ngày)`;
      } else {
        line.textContent = head + `${formatPoints(day.points)} / ${day.goal} point (${day.percent}%) · ` +
          (day.missing ? `còn ${formatPoints(day.missing)} point` : 'đạt mục tiêu ngày ✓');
      }
      const reached = !!day.goal && !day.missing;
      line.classList.toggle('done', reached);
      bar.classList.toggle('done', reached);
      bar.value = Math.min(100, day.percent);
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
      const summary = summarizeMonth(result.data, twoStaff);
      const { count, points: total, target: goal, percent } = summary;
      if (document.activeElement !== target) target.value = goal || '';
      if (document.activeElement !== workingDays) workingDays.value = summary.workingDays || '';
      target.disabled = result.archived;
      workingDays.disabled = result.archived;
      $('#reportSummary').textContent = `${count} ticket · ${formatPoints(total)} point` + (goal ? ` · ${percent}% target` : '');
      $('#reportKpi').textContent = kpiText(summary);
      $('#reportProgress').value = Math.min(100, percent);
      renderToday(result.data, month === reportService.current() && !result.archived);
      const editable = !result.archived;
      const rows = [...result.data.entries].sort((a, b) => b.at - a.at).map(entry => entryRow(month, entry, editable));
      list.replaceChildren(...(rows.length ? rows : [el('p', 'empty', 'Chưa có ticket nào trong tháng này.')]));
    }

    function open() {
      shownMonth = reportService.current();
      renderStaff();
      if (!dialog.open) dialog.showModal();
      render();
      link.focus();
    }

    monthSelect.addEventListener('change', () => { shownMonth = monthSelect.value; render(); });
    target.addEventListener('change', () => { reportService.setPlan(shownMonth, { target: Number(target.value) || 0 }); render(); });
    workingDays.addEventListener('change', () => { reportService.setPlan(shownMonth, { workingDays: Number(workingDays.value) || 0 }); render(); });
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
    link.addEventListener('paste', pasteLink);
    link.addEventListener('input', (event) => { if (event.inputType !== 'insertFromPaste') setTitle(''); });   // sửa tay link => tên cũ không còn đúng
    $('#reportBtn').addEventListener('click', open);
    $('#reportClose').addEventListener('click', () => dialog.close());
    $('#reportBackup').addEventListener('click', () => { reportService.backupNow(); flash($('#reportBackup'), 'Đã tải ✓'); });
    const picker = $('#reportImport');
    $('#reportImportBtn').addEventListener('click', () => picker.click());
    picker.addEventListener('change', async () => {
      const file = picker.files[0];
      picker.value = '';   // chọn lại cùng file vẫn chạy
      if (!file) return;
      const result = await reportService.importFile(file);
      alert(result ? MESSAGES.imported(result) : MESSAGES.badFile);
      render();
    });
    $('#reportHtml').addEventListener('click', async () => {
      if (await reportService.downloadHtml(shownMonth)) flash($('#reportHtml'), 'Đã tải ✓'); else alert(MESSAGES.badArchive);
    });

    return { open };
  }

  TW.ui.reportDialog = { createReportDialog };
})(window.TW);
