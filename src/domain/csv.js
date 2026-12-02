// src/domain/csv.js — Đọc chữ CSV (RFC 4180) thành mảng dòng: ô trong ngoặc kép có dấu phẩy / xuống dòng / "" vẫn đúng.
(function (TW) {
  'use strict';

  const QUOTE = '"';
  const BOM = '﻿';

  /**
   * @param {string} text   nội dung file CSV (có thể có BOM, xuống dòng \r\n)
   * @returns {string[][]}  mỗi dòng 1 mảng ô; dòng trống thành [''] (bên gọi tự bỏ)
   */
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const source = text.startsWith(BOM) ? text.slice(1) : text;
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (quoted) {
        if (char !== QUOTE) cell += char;
        else if (source[index + 1] === QUOTE) { cell += QUOTE; index += 1; }   // "" trong ô = 1 dấu "
        else quoted = false;
      } else if (char === QUOTE) quoted = true;
      else if (char === ',') { row.push(cell); cell = ''; }
      else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (char !== '\r') cell += char;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  TW.domain.csv = { parseCsv };
})(window.TW);
