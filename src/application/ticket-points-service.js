// src/application/ticket-points-service.js — Tính point cuối tháng từ file CSV người dùng chọn. Chỉ đọc rồi tính, KHÔNG lưu gì:
// file có tên tiệm / MID của merchant (docs/SECURITY.md), đóng hộp là mất.
(function (TW) {
  'use strict';

  const { parseCsv } = TW.domain.csv;
  const { estimatePoints } = TW.domain.ticketPoints;

  /** @param {{ context: object, files: FileAdapter }} deps */
  function createTicketPointsService({ context, files }) {
    const config = context.app.ticketPoints;

    return {
      /**
       * @param {File} file
       * @returns {Promise<{ months: object[] } | { error: 'unreadable' | 'noHeader' | 'noTickets' }>}
       */
      async load(file) {
        const text = await files.readText(file);
        if (text === null) return { error: 'unreadable' };
        return estimatePoints({ rows: parseCsv(text), config });
      }
    };
  }

  TW.application.ticketPointsService = { createTicketPointsService };
})(window.TW);
