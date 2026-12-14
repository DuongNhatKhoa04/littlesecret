// src/domain/caller-line.js — Đọc dòng người gọi copy từ tin Chuyển case / Telegram (vd "CBN: (315) 941-7310 - Nhung - Owner")
// để dán 1 lần vào ô Phone / Tên merchant của form ticket. Thiếu phần nào (Tên, Vai trò, ngôn ngữ) vẫn đọc được phần còn lại.
(function (TW) {
  'use strict';

  const { formatPhoneInput } = TW.domain.text;
  const LABELED_LINE = /^\s*(?:CBN|FT)\s*:\s*(.*)$/i;   // tin Chuyển case: CBN: … hoặc FT: …
  const PART_SEPARATOR = /\s+[-–]\s+/;                 // " - " (MKT / CS / Tech) hoặc " – " (mẫu Sales cũ)
  const NAME_WITH_ROLE = /^(.*?)\s*\(([^()]+)\)$/;     // mẫu Sales cũ: "Mr. Vương (Owner)"
  const PHONE_DIGITS = /^\+?[\d\s().-]+$/;
  const US_PHONE = /^1?\d{10}$/;

  const findIgnoringCase = (list, text) => list.find(item => item.toLowerCase() === text.toLowerCase()) || '';
  const isPhone = (part) => PHONE_DIGITS.test(part) && US_PHONE.test(part.replace(/\D/g, ''));

  /** Dòng CBN / FT trong đoạn dán (dán cả tin cũng được); không có nhãn thì chỉ nhận đoạn 1 dòng. */
  function callerText(text) {
    const lines = text.split(/\r?\n/);
    const labeled = lines.map(line => line.match(LABELED_LINE)).find(Boolean);
    if (labeled) return { body: labeled[1], labeled: true };
    const filled = lines.filter(line => line.trim());
    return filled.length === 1 ? { body: filled[0], labeled: false } : null;
  }

  /** "Mr. Vương (Owner)" => ["Mr. Vương", "Owner"] khi chữ trong ngoặc là vai trò. */
  function splitParts(body, roles) {
    return body.trim().split(PART_SEPARATOR).flatMap(part => {
      const match = part.match(NAME_WITH_ROLE);
      return match && findIgnoringCase(roles, match[2].trim()) ? [match[1], match[2].trim()] : [part];
    }).map(part => part.trim()).filter(Boolean);
  }

  /**
   * @param {string} text   chữ dán vào
   * @param {{ roles: string[], langs: string[] }} options   vai trò / ngôn ngữ có sẵn (viết hoa thường thế nào cũng nhận)
   * @returns {{ phone: string, name: string, role: string, lang: string } | null}
   *   null = không phải dòng người gọi (để ô nhập dán như bình thường). Phần không có => ''.
   */
  function parseCallerLine(text, { roles, langs }) {
    const found = callerText(text);
    if (!found) return null;
    const parts = splitParts(found.body, roles);
    const phonePart = parts.find(isPhone) || '';
    // Không có nhãn CBN / FT thì phải có số phone và ít nhất 1 phần khác, tránh nhầm khi dán 1 số / 1 cái tên
    if (!found.labeled && (!phonePart || parts.length < 2)) return null;
    const rest = parts.filter(part => part !== phonePart);
    const role = rest.map(part => findIgnoringCase(roles, part)).find(Boolean) || '';
    const lang = rest.map(part => findIgnoringCase(langs, part)).find(Boolean) || '';
    const name = rest.filter(part => !findIgnoringCase(roles, part) && !findIgnoringCase(langs, part)).join(' - ');
    const caller = { phone: phonePart ? formatPhoneInput(phonePart) : '', name, role, lang };
    return caller.phone || caller.name || caller.role ? caller : null;
  }

  TW.domain.callerLine = { parseCallerLine };
})(window.TW);
