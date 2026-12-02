// src/infrastructure/text-packer.js — Nén chữ (gzip, API sẵn của Chrome) thành base64 để cất vào localStorage gọn hơn. Lỗi => null, không throw.
(function (TW) {
  'use strict';

  const CHUNK = 0x8000;   // String.fromCharCode(...bytes) quá dài thì tràn stack

  const run = (bytes, transform) => new Response(new Blob([bytes]).stream().pipeThrough(transform));

  /** @returns {TextPacker} */
  function createTextPacker() {
    return {
      async pack(text) {
        try {
          const bytes = new Uint8Array(await run(new TextEncoder().encode(text), new CompressionStream('gzip')).arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
          return btoa(binary);
        } catch (error) { return null; }
      },
      async unpack(packed) {
        try {
          const bytes = Uint8Array.from(atob(packed), char => char.charCodeAt(0));
          return await run(bytes, new DecompressionStream('gzip')).text();
        } catch (error) { return null; }
      }
    };
  }

  TW.infra.textPacker = { createTextPacker };
})(window.TW);
