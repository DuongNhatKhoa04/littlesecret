// src/ui/points-dialog.js — Hộp "Point cuối tháng (ước tính)" (menu Khác → Tính point từ file CSV): chọn / kéo thả file CSV,
// xem tổng point ước tính theo tháng, theo mức point, theo Type, case chia điểm theo Outcome, case Outcome khác chưa có quy tắc, ticket không có point.
(function (TW) {
  'use strict';

  const { $, el } = TW.ui.dom;
  const ERRORS = {
    unreadable: 'Không đọc được file. Chọn lại file CSV.',
    noHeader: 'File không có đủ cột ID, Name, Type, Outcome, Resolved At, Resolved By. Chọn đúng file CSV xuất từ ticket system (Tickets_….csv).',
    noTickets: 'File không có ticket nào.'
  };
  const UNKNOWN_MONTH = 'Không rõ tháng';

  const formatPoint = (value) => String(Math.round(value * 100) / 100);
  const monthLabel = (month) => (month ? `${Number(month.slice(5))}/${month.slice(0, 4)}` : UNKNOWN_MONTH);

  /** Bảng nhỏ: mọi ô là chữ (textContent), tên tiệm trong file là dữ liệu ngoài nên không dùng innerHTML. */
  function table(headers, rows) {
    const node = el('table', 'points-table');
    const head = el('tr');
    headers.forEach(text => head.append(el('th', '', text)));
    node.append(head, ...rows.map(cells => {
      const row = el('tr');
      cells.forEach(text => row.append(el('td', '', String(text))));
      return row;
    }));
    return node;
  }

  const section = (title, ...children) => {
    const node = el('section', 'points-section');
    node.append(el('h3', '', title), ...children);
    return node;
  };

  function headline(summary) {
    const node = el('div', 'points-total');
    node.append(el('b', '', `${formatPoint(summary.total)} point`),
      el('span', '', ` · ${summary.tickets} ticket · tháng ${monthLabel(summary.month)} · ước tính theo point ở cột Type`));
    return node;
  }

  const ROLE_LABELS = { close: 'Mình close', help: 'Người khác close' };

  /**
   * Case chia điểm theo Outcome (vd Completed by 2 staffs #2 => × 1.3 × 70% nếu Resolved By là mình, × 60% nếu người khác):
   * tổng đã tính theo hệ số, liệt kê để đối chiếu. Chưa nhập tên tech => mọi case tính như người khác close.
   */
  function sharedSection(shared, techName) {
    const note = el('p', 'status', `${shared.count} case (mình close ${shared.closed}) · point Type ${formatPoint(shared.typeTotal)} → tính ${formatPoint(shared.total)} point (đã cộng vào tổng).`);
    const children = [note];
    if (!techName) children.push(el('p', 'warn', 'Chưa nhập Tên tech: đang tính mọi case như người khác close. Nhập tên (vd Ryan Duong) để case mình close được tính 70% thay vì 60%.'));
    const rows = shared.items.map(ticket => [ticket.id, ticket.name, ticket.type, formatPoint(ticket.typePoint), ticket.resolvedBy, ROLE_LABELS[ticket.role],
      '× ' + formatPoint(ticket.share), formatPoint(ticket.point), ticket.outcome]);
    children.push(table(['ID', 'Tên', 'Type', 'Point Type', 'Resolved By', 'Ai close', 'Hệ số', 'Point tính', 'Outcome'], rows));
    return section('Case chia điểm (Outcome)', ...children);
  }

  /** Case Outcome khác chưa có quy tắc chia điểm: đã cộng đủ point Type vào tổng nhưng điểm thật có thể khác => tách riêng để đối chiếu. */
  function specialSection(special) {
    const note = el('p', 'status', `${special.count} case · ${formatPoint(special.total)} point (đã cộng vào tổng). ` +
      `Bỏ hẳn nhóm này: ${formatPoint(special.withoutTotal)} point. Điểm thật của các case này xem ở Outcome.`);
    const rows = special.items.map(ticket => [ticket.id, ticket.name, ticket.type, formatPoint(ticket.point), ticket.outcome]);
    return section('Case tính điểm khác (Outcome)', note, table(['ID', 'Tên', 'Type', 'Point', 'Outcome'], rows));
  }

  function render(summary, techName) {
    const result = $('#pointsResult');
    result.textContent = '';
    result.append(headline(summary),
      section('Theo mức point', table(['Point', 'Số ticket', 'Tổng'], summary.byPoint.map(row => [formatPoint(row.point), row.count, formatPoint(row.total)]))));
    if (summary.shared.count) result.append(sharedSection(summary.shared, techName));
    if (summary.special.count) result.append(specialSection(summary.special));
    if (summary.noPoint.length) {
      result.append(section('Không có point ở Type (không tính)', table(['ID', 'Tên', 'Type'], summary.noPoint.map(ticket => [ticket.id, ticket.name, ticket.type]))));
    }
    result.append(section('Theo Type', table(['Type', 'Point', 'Số ticket', 'Tổng'],
      summary.byType.map(row => [row.type, formatPoint(row.point), row.count, formatPoint(row.total)]))));
  }

  /** @param {{ ticketPointsService: object }} deps */
  function createPointsDialog({ ticketPointsService }) {
    const dialog = $('#pointsDlg');
    const monthSelect = $('#pointsMonth');
    const techInput = $('#pointsTech');
    let months = [];

    function showError(code) {
      $('#pointsError').textContent = code ? ERRORS[code] : '';
      $('#pointsError').hidden = !code;
    }

    const showMonth = (index) => render(months[index], ticketPointsService.techName().trim());

    /** keepMonth: đổi tên tech => giữ tháng đang xem (danh sách tháng không đổi). */
    function show(result, keepMonth = false) {
      const shown = keepMonth ? Number(monthSelect.value) || 0 : 0;
      showError(result.error);
      months = result.months || [];
      monthSelect.textContent = '';
      months.forEach((summary, index) => { const option = el('option', '', monthLabel(summary.month)); option.value = String(index); monthSelect.append(option); });
      monthSelect.hidden = months.length < 2;
      monthSelect.value = String(shown);
      if (months.length) showMonth(shown); else $('#pointsResult').textContent = '';
    }

    async function load(file) {
      if (file) show(await ticketPointsService.load(file));
    }

    techInput.value = ticketPointsService.techName();
    techInput.addEventListener('input', () => {
      const result = ticketPointsService.setTechName(techInput.value);
      if (result) show(result, true);
    });

    $('#pointsOpen').addEventListener('click', () => dialog.showModal());
    $('#pointsClose').addEventListener('click', () => dialog.close());
    $('#pointsPick').addEventListener('click', () => $('#pointsFile').click());
    $('#pointsFile').addEventListener('change', (event) => { load(event.target.files[0]); event.target.value = ''; });
    monthSelect.addEventListener('change', () => showMonth(Number(monthSelect.value)));
    $('#pointsBody').addEventListener('dragover', (event) => event.preventDefault());
    $('#pointsBody').addEventListener('drop', (event) => { event.preventDefault(); load(event.dataTransfer.files[0]); });
  }

  TW.ui.pointsDialog = { createPointsDialog };
})(window.TW);
