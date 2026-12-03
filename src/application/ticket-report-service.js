// src/application/ticket-report-service.js — Ticket report cá nhân: ghi link + point, target từng tháng, hết tháng tự tải file HTML, tháng cũ nén lại,
// mỗi ngày tự tải 1 file JSON sao lưu (mất dữ liệu trình duyệt thì nhập lại).
(function (TW) {
  'use strict';

  const R = TW.domain.ticketReport;
  const { buildReportHtml } = TW.domain.ticketReportHtml;
  const F = TW.domain.ticketReportFile;
  const HTML_TYPE = 'text/html';

  /**
   * @param {{ config: { storageKey: string, keepMonths: number, utcOffsetMinutes?: number }, storage: KeyValueStore, packer: TextPacker, files: FileAdapter, now?: () => Date }} deps
   */
  function createTicketReportService({ config, storage, packer, files, now = () => new Date() }) {
    let report = R.sanitizeReport(storage.read(config.storageKey));
    const zone = config.utcOffsetMinutes;   // ngày / tháng tính theo múi này (giờ VN), không theo múi giờ của máy
    const wallNow = () => R.wallDate(now().getTime(), zone);
    const current = () => R.monthKey(wallNow());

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
      const { fileName, html } = buildReportHtml({ month, data: result.data, zone });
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

    /**
     * Ticket đầu tiên trong ngày: tải file JSON toàn bộ report (gồm cả ngày hôm trước). Gắn vào lúc ghi ticket chứ không lúc mở app:
     * mở app có thể đã tự tải file HTML cuối tháng, Chrome chặn trang tự tải file thứ 2.
     */
    function downloadBackup() {
      const { fileName, text } = F.createReportFile({ report, savedAt: now(), zone });
      files.download(fileName, text);
    }

    function backupDaily() {
      const today = F.dayKey(wallNow());
      if (report.backupDay === today) return;
      downloadBackup();
      commit({ ...report, backupDay: today });
    }

    /** Gộp file sao lưu report vào máy (không xóa gì). null = không phải file report. */
    async function importFile(file) {
      const incoming = F.parseReportFile(await files.readJson(file));
      if (!incoming) return null;
      const { report: merged, added } = F.mergeReports(report, incoming);
      return { added, saved: commit(merged) };
    }

    return {
      current,
      zone,
      /** Bây giờ theo múi của report (Date có getDate… = giờ VN). */
      wallNow,
      importFile,
      /** Nút Sao lưu ngay (vd cuối ca): tải file JSON đủ mọi ticket tới giờ. Không đổi lịch tự tải ticket đầu ngày. */
      backupNow: downloadBackup,
      months: () => R.listMonths(report, current()),
      readMonth,
      isArchived: (month) => month in report.archived,
      /**
       * Ghi 1 ticket vào tháng hiện tại. Link trống => 'empty'; link đã có trong tháng và chưa cho phép trùng => 'duplicate'.
       * Lưu được thì xong ticket đầu tiên trong ngày tự tải file sao lưu.
       * @returns {'saved'|'unsaved'|'empty'|'duplicate'}   unsaved = không lưu được xuống máy, đã tải file sao lưu thay
       */
      add({ link, point, title = '', note = '', allowDuplicate = false }) {
        if (!link.trim()) return 'empty';
        const month = current();
        if (!allowDuplicate && R.hasLink(report.months[month] || R.emptyMonth(), link)) return 'duplicate';
        // Không lưu được xuống máy: tải file ngay, đóng trang là mất
        if (!commit(R.addEntry(report, { month, link, point, title, note, at: now().getTime() }))) { downloadBackup(); return 'unsaved'; }
        backupDaily();
        return 'saved';
      },
      remove: (month, at) => !(month in report.archived) && commit(R.removeEntry(report, { month, at })),
      /** Target / số ngày làm của 1 tháng (chỉ tháng chưa nén). @param {{ target?: number, workingDays?: number }} plan */
      setPlan: (month, plan) => !(month in report.archived) && commit(R.setPlan(report, { month, ...plan })),
      downloadHtml,
      closeFinishedMonths
    };
  }

  TW.application.ticketReportService = { createTicketReportService };
})(window.TW);
