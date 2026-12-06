"use strict";
const QF1 = (() => {
  const LIMIT = 1024 * 1024;
  const natural = s => /^(0|[1-9][0-9]{0,6})$/.test(s) ? Number(s) : NaN;
  function decode(s) {
    if (!/^[a-zA-Z0-9_-]+$/.test(s)) throw new Error("Base64URL");
    return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  }
  function parse(raw) {
    if (typeof raw !== "string" || raw.length > 750) return null;
    const p = raw.split("|");
    if (p[0] !== "QF1" || !/^[a-f0-9]{16}$/.test(p[2])) return null;
    const id = p[2];
    try {
      if (p[1] === "M" && p.length === 7) {
        const size = natural(p[3]), chunk = natural(p[4]);
        if (!(size >= 0 && size <= LIMIT && chunk >= 32 && chunk <= 512) ||
            !/^[a-f0-9]{64}$/.test(p[5]) || p[6].length > 340) return null;
        const name = new TextDecoder("utf-8", {fatal:true}).decode(decode(p[6]));
        return {type:"M", id, size, chunk, sha:p[5], name, total:Math.ceil(size / chunk)};
      }
      if (p[1] === "D" && p.length === 5) {
        const index = natural(p[3]);
        if (!Number.isInteger(index) || index >= LIMIT / 32 || p[4].length > 683) return null;
        return {type:"D", id, index, bytes:decode(p[4])};
      }
    } catch (_) { /* Ignore malformed frames. */ }
    return null;
  }
  class Transfer {
    constructor(meta) {
      this.meta = meta;
      this.parts = new Map();
    }
    add(p) {
      const m = this.meta;
      if (p.type !== "D" || p.id !== m.id || p.index >= m.total ||
          p.bytes.length !== Math.min(m.chunk, m.size - p.index*m.chunk) ||
          this.parts.has(p.index)) return false;
      this.parts.set(p.index, p.bytes);
      return true;
    }
    async verify() {
      const m = this.meta;
      if (this.parts.size !== m.total) throw new Error("Missing chunks");
      const bytes = new Uint8Array(m.size);
      for (const [index, part] of this.parts) bytes.set(part, index * m.chunk);
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      if (Array.from(hash, x => x.toString(16).padStart(2, "0")).join("") !== m.sha) {
        throw new Error("SHA-256 mismatch");
      }
      return bytes;
    }
  }
  function safeName(name) {
    let s = name.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_").replace(/^[. ]+|[. ]+$/g, "");
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s)) s = "_" + s;
    return s || "received.bin";
  }
  return {parse, Transfer, safeName};
})();
if (typeof module !== "undefined") module.exports = QF1;
