import { check, parse, MB } from "./model.js";
const encoder = new TextEncoder();
export const bytes = (s) => encoder.encode(s);
export function base64(buf) {
  const a = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < a.length; i += 32768) binary += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(binary);
}
export const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
export async function dataURL(blob) {
  return "data:" + blob.type + ";base64," + base64(await blob.arrayBuffer());
}
export async function documentBlob(blob, photo = false) {
  check(blob.size <= (photo ? 24 : 12) * MB, "Archivo demasiado grande.");
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const start = String.fromCharCode(...b);
  const type = start.startsWith("%PDF-")
    ? "application/pdf"
    : start.startsWith("\xff\xd8\xff")
      ? "image/jpeg"
      : start.startsWith("\x89PNG\r\n\x1a\n")
        ? "image/png"
        : start.startsWith("RIFF") && start.endsWith("WEBP")
          ? "image/webp"
          : "";
  check(
    type &&
      (!photo || type !== "application/pdf") &&
      (!blob.type || blob.type === type || blob.type === "application/octet-stream"),
    "Usa un PDF, JPEG, PNG o WebP válido.",
  );
  return blob.slice(0, blob.size, type);
}
export async function fromURL(url, photo = false) {
  check(typeof url === "string" && url.length <= 17 * MB, "Adjunto fuera de límite.");
  const parts = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([a-zA-Z0-9+/]+=*)$/.exec(
    url,
  );
  check(parts, "Adjunto no admitido.");
  return documentBlob(new Blob([decode(parts[2])], { type: parts[1] }), photo);
}
export async function optimize(file, side = 1920) {
  const blob =
      /^image\/hei[cf]$/.test(file.type) && file.size <= 24 * MB
        ? file
        : await documentBlob(file, true),
    url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw Error("El navegador no puede leer esta foto. Prueba con JPEG o PNG.");
    });
    check(img.width * img.height <= 60000000, "Imagen demasiado grande.");
    const scale = Math.min(1, side / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) =>
      c.toBlob(
        (blob) => (blob ? ok(blob) : no(Error("No se pudo procesar la foto."))),
        "image/jpeg",
        0.84,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
const suffix = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};
export function filename(doc) {
  return doc.name.replace(/[^\p{L}\p{N} _-]/gu, "_").slice(0, 100) + suffix[doc.blob.type];
}
export function crc32(b) {
  let c = 0xffffffff;
  for (const x of b) {
    c ^= x;
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
// Perfil ZIP STORE V0.3. Exactamente una entrada, sin rutas ni expansión.
const name = bytes("travelbook-backup.json"),
  offset = 30 + name.length,
  central = 46 + name.length;
export function zip(text) {
  const b = bytes(text),
    size = b.length,
    l = offset + size,
    e = l + central;
  check(size <= 150 * MB, "La copia supera 150 MiB.");
  const out = new Uint8Array(e + 22),
    v = new DataView(out.buffer);
  const word = (p, x) => v.setUint16(p, x, true),
    long = (p, x) => v.setUint32(p, x, true);
  const crc = crc32(b);
  long(0, 0x04034b50);
  word(4, 20);
  long(14, crc);
  long(18, size);
  long(22, size);
  word(26, name.length);
  out.set(name, 30);
  out.set(b, offset);
  long(l, 0x02014b50);
  word(l + 4, 20);
  word(l + 6, 20);
  long(l + 16, crc);
  long(l + 20, size);
  long(l + 24, size);
  word(l + 28, name.length);
  out.set(name, l + 46);
  long(e, 0x06054b50);
  word(e + 8, 1);
  word(e + 10, 1);
  long(e + 12, central);
  long(e + 16, l);
  return out;
}
export function unzip(buf) {
  const a = new Uint8Array(buf),
    v = new DataView(a.buffer);
  const valid = (x) =>
    check(x, "ZIP dañado o incompatible. Se requiere una copia original de TravelBook.");
  valid(a.length > offset + central + 22 && a.length <= 151 * MB);
  const word = (p) => v.getUint16(p, true),
    long = (p) => v.getUint32(p, true);
  const size = long(18),
    l = offset + size,
    e = l + central;
  valid(size <= 150 * MB && e + 22 === a.length);
  valid(long(0) === 0x04034b50 && long(6) === 0 && long(22) === size && long(26) === name.length);
  valid(
    long(l) === 0x02014b50 &&
      long(l + 8) === 0 &&
      long(l + 20) === size &&
      long(l + 24) === size &&
      long(l + 28) === name.length &&
      long(l + 32) === 0 &&
      long(l + 42) === 0,
  );
  valid(
    long(e) === 0x06054b50 &&
      long(e + 4) === 0 &&
      word(e + 8) === 1 &&
      word(e + 10) === 1 &&
      long(e + 12) === central &&
      long(e + 16) === l &&
      word(e + 20) === 0,
  );
  valid(name.every((x, i) => a[30 + i] === x && a[l + 46 + i] === x));
  const b = a.subarray(offset, l);
  valid(crc32(b) === long(14) && long(14) === long(l + 16));
  return parse(new TextDecoder("utf-8", { fatal: true }).decode(b));
}
