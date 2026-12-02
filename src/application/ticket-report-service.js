// src/application/ticket-report-service.js — Ticket report cá nhân: ghi link + point, target từng tháng, hết tháng tự tải file HTML, tháng cũ nén lại.
(function (TW) {
  'use strict';

  const R = TW.domain.ticketReport;
  const { buildReportHtml } = TW.domain.ticketReportHtml;
  const HTML_TYPE = 'text/html';

  /**
   * @param {{ config: { storageKey: string, keepMonths: number }, storage: KeyValueStore, packer: TextPacker, files: FileAdapter, now?: () => Date }} deps
   */
  function createTicketReportService({ config, storage, packer, files, now = () => new Date() }) {
    let report = R.sanitizeReport(storage.read(config.storageKey));
    const current = () => R.monthKey(now());

    /** false = không lưu được (localStorage đầy / bị chặn): dữ liệu vẫn còn trong phiên này. */
    function commit(next) {
      report = next;
      return storage.write(config.storageKey, report);
    }

    /** Tháng đã nén: giải nén để xem / tải HTML (không sửa). null = bản nén hỏng. */
    async function readMonth(month) {
      if (!(month in report.archived)) return { data: report.months[month] || R.emptyMonth(), archived: false };
      const text = await packer.unpack(report.archived[month]);
      let raw = null;
      try { raw = text && JSON.parse(text); } catch (error) { raw = null; }
      return raw ? { data: R.sanitizeMonth(raw), archived: true } : null;
    }

    async function downloadHtml(month) {
      const result = await readMonth(month);
      if (!result) return false;
      const { fileName, html } = buildReportHtml({ month, data: result.data });
      files.download(fileName, html, HTML_TYPE);
      return true;
    }

    /**
     * Mở app: tháng đã qua chưa tải HTML thì tải (chỉ 1 file mỗi lần mở: Chrome chặn tự tải nhiều file), rồi nén các tháng ngoài keepMonths.
     * Nén lỗi thì giữ nguyên tháng đó, lần mở sau thử lại.
     */
    async function closeFinishedMonths() {
      const [pending] = R.unexportedPastMonths(report, current());
      if (pending && await downloadHtml(pending)) commit(R.markExported(report, pending));
      for (const month of R.monthsToArchive(report, { current: current(), keepMonths: config.keepMonths })) {
        const packed = await packer.pack(JSON.stringify(report.months[month]));
        if (packed) commit(R.archiveMonth(report, { month, packed }));
      }
      return pending || null;
    }

    return {
      current,
      months: () => R.listMonths(report, current()),
      readMonth,
      isArchived: (month) => month in report.archived,
      /**
       * Ghi 1 ticket vào tháng hiện tại. Link trống => 'empty'; link đã có trong tháng và chưa cho phép trùng => 'duplicate'.
       * @returns {'saved'|'unsaved'|'empty'|'duplicate'}   unsaved = đã ghi trong phiên nhưng không lưu được xuống máy
       */
      add({ link, point, allowDuplicate = false }) {
        if (!link.trim()) return 'empty';
        const month = current();
        if (!allowDuplicate && R.hasLink(report.months[month] || R.emptyMonth(), link)) return 'duplicate';
        return commit(R.addEntry(report, { month, link, point, at: now().getTime() })) ? 'saved' : 'unsaved';
      },
      remove: (month, at) => !(month in report.archived) && commit(R.removeEntry(report, { month, at })),
      setTarget: (month, target) => !(month in report.archived) && commit(R.setTarget(report, { month, target })),
      downloadHtml,
      closeFinishedMonths
    };
  }

  TW.application.ticketReportService = { createTicketReportService };
})(window.TW);
