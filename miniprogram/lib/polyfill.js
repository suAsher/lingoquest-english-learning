/** The mini program runtime lacks a few web APIs the shared learning rules use. */
const g = typeof globalThis !== "undefined" ? globalThis : this;
if (g && typeof g.TextEncoder === "undefined") {
  g.TextEncoder = class {
    encode(text) {
      const bytes = [];
      for (const char of String(text)) {
        const code = char.codePointAt(0);
        if (code < 0x80) bytes.push(code);
        else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
        else if (code < 0x10000)
          bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
        else
          bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      }
      return Uint8Array.from(bytes);
    }
  };
}
// Learning records are plain JSON data, so a JSON round trip is a faithful copy.
if (g && typeof g.structuredClone === "undefined")
  g.structuredClone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
module.exports = {};
