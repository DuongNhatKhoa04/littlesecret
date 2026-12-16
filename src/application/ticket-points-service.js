// src/application/ticket-points-service.js — Tính point cuối tháng từ file CSV người dùng chọn. Chỉ đọc rồi tính, KHÔNG lưu file / kết quả:
// file có tên tiệm / MID của merchant (docs/SECURITY.md), đóng trang là mất. Chỉ lưu tên tech (vd Ryan Duong) để lần sau khỏi gõ lại.
(function (TW) {
  'use strict';

  const { parseCsv } = TW.domain.csv;
  const { estimatePoints } = TW.domain.ticketPoints;
  const { asString } = TW.domain.text;

  /** @param {{ context: object, files: FileAdapter, storage: KeyValueStore }} deps */
  function createTicketPointsService({ context, files, storage }) {
    const config = context.app.ticketPoints;
    const key = context.app.techNameKey;
    let techName = asString(storage.read(key));
    let rows = null;   // file vừa chọn (chỉ trong bộ nhớ): đổi tên tech thì tính lại không cần chọn lại file

    const estimate = () => estimatePoints({ rows, config, techName: techName.trim() });

    return {
      techName: () => techName,
      /** Đổi tên tech => lưu, tính lại file đang mở. @returns {object | null}   null = chưa chọn file */
      setTechName(value) {
        techName = value;
        storage.write(key, techName);
        return rows ? estimate() : null;
      },
      /**
       * @param {File} file
       * @returns {Promise<{ months: object[] } | { error: 'unreadable' | 'noHeader' | 'noTickets' }>}
       */
      async load(file) {
        const text = await files.readText(file);
        rows = text === null ? null : parseCsv(text);
        return rows ? estimate() : { error: 'unreadable' };
      }
    };
  }

  TW.application.ticketPointsService = { createTicketPointsService };
})(window.TW);
