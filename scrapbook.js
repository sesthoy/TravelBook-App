import { selected, check } from "./model.js";
import { bytes } from "./files.js";
const W = 1240,
  H = 1754,
  teal = "#285B59",
  ink = "#354047",
  gold = "#D39A38",
  brick = "#C77450";
function generator(seed) {
  let x = 2166136261;
  for (const c of seed) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
export function templateFor(n, hasText, r) {
  const choices =
    n >= 4 ? [2, 4] : n === 3 ? [2, 3, 4] : n === 2 ? [3, 4, 5] : n ? (hasText ? [1, 5] : [5]) : [1];
  return choices[Math.floor(r() * choices.length)];
}
const fmt = (d) =>
  new Date(d + "T12:00Z").toLocaleDateString("es", { dateStyle: "long", timeZone: "UTC" });
function sheet(rand) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  c.fillStyle = "#FCF8ED";
  c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(620, 880, 200, 620, 880, 1120);
  g.addColorStop(0, "#ffffff00");
  g.addColorStop(1, "#CE914931");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#96612312";
  for (let i = 0; i < 27000; i++) c.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 1 + rand() * 2);
  const path = (s, color, width = 4) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.stroke(new Path2D(s));
  };
  const font = (size, bold = false) =>
    (c.font = (bold ? "700 " : "400 ") + size + "px Caveat, sans-serif");
  function label(s, x, y, size, color = teal, limit = 1050) {
    font(size, true);
    c.fillStyle = color;
    c.textAlign = "center";
    c.fillText(s, x, y, limit);
  }
  function tape(x, y, w, color, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.globalAlpha = 0.8;
    c.fillStyle = color;
    c.fillRect(-w / 2, -19, w, 38);
    c.fillStyle = "#ffffff36";
    for (let i = 0; i < 130; i++) c.fillRect(rand() * w - w / 2, rand() * 34 - 17, rand() * 15, 1);
    c.restore();
  }
  function sketch(x, y, k) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    path(
      "M0 98L24 72V95L48 60V98L76 61V33L83 11L90 33V59L114 94V56L131 34L149 56V98L171 68V43H192V98 M3 106 Q90 98 210 106 M83 12V0 M124 96V78Q131 60 138 78V96 M180 54V64 M57 86V92 M34 85V91",
      brick,
      3,
    );
    c.restore();
  }
  function flourish(x, y) {
    c.save();
    c.translate(x, y);
    path(
      "M0 65Q5 121 51 115Q93 111 96 65Q47 75 0 65ZM96 72C127 50 129 104 89 96M-15 116 Q40 145 123 113M18 45Q39 28 20 9M46 42Q75 24 48 0M73 40Q90 21 78 7",
      ink,
      3,
    );
    c.restore();
  }
  function heading(title, date, cover) {
    const y = cover ? 368 : 147;
    if (cover) sketch(488, 56, 1.3);
    else sketch(65, 68, 0.8);
    label(title, 620, y, cover ? 153 : 116, teal, cover ? 1100 : 745);
    const dy = y + 73;
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = 0.16;
      path(
        "M" +
          (314 + rand() * 37) +
          " " +
          (dy + i * 6) +
          " Q604 " +
          (dy - 20 + i * 6) +
          " " +
          (900 + rand() * 42) +
          " " +
          (dy - 16 + i * 6),
        brick,
        28,
      );
    }
    c.globalAlpha = 1;
    label(date, 620, dy + 32, 48, ink, 627);
    path("M510 " + (dy + 74) + "q105 -27 223 -8", teal, 5);
    path("M1022 107l36 -46M1045 127l62 -20M1045 152l43 5", gold, 6);
  }
  async function photo(blob, [x, y, w, h], i) {
    const url = URL.createObjectURL(blob),
      im = new Image();
    try {
      im.src = url;
      await im.decode();
      const scale = Math.min((w - 45) / im.naturalWidth, (h - 70) / im.naturalHeight);
      const a = im.naturalWidth * scale,
        b = im.naturalHeight * scale;
      c.save();
      c.translate(x + w / 2, y + h / 2);
      c.rotate((i % 2 ? 1 : -1) * (0.02 + rand() * 0.035));
      c.shadowColor = "#4a32274d";
      c.shadowBlur = 14;
      c.shadowOffsetY = 9;
      c.fillStyle = "white";
      c.fillRect(-a / 2 - 13, -b / 2 - 13, a + 26, b + 54);
      c.shadowColor = "transparent";
      c.drawImage(im, -a / 2, -b / 2, a, b);
      tape(0, -b / 2 - 8, Math.min(190, a * 0.55), [gold, teal, brick][i % 3], rand() * 0.24 - 0.12);
      c.restore();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function prose(value, [x, y, w, h]) {
    font(44);
    c.fillStyle = ink;
    c.textAlign = "left";
    const lh = 61;
    let pos = 0;
    for (let line = 0; line < Math.floor(h / lh) && pos < value.length; line++) {
      let end = pos,
        last = pos;
      while (end < value.length && value[end] !== "\n") {
        const next = end + (value.codePointAt(end) > 65535 ? 2 : 1);
        if (c.measureText(value.slice(pos, next)).width > w - 12 && end > pos) {
          if (last > pos) end = last;
          break;
        }
        if (/\s/.test(value[end])) last = next;
        end = next;
      }
      c.fillText(value.slice(pos, end), x, y + 45 + lh * line, w);
      pos = end + (value[end] === "\n" ? 1 : 0);
    }
    return value.slice(pos);
  }
  function finish(num) {
    if (num) {
      label("p. " + num, 1090, 1694, 42, ink, 145);
      path("M1030 1713q65 -16 123 -7", brick, 4);
      tape(145, 1682, 145, gold, 0.19);
    }
    return new Promise((ok, no) =>
      canvas.toBlob(
        (b) => {
          canvas.width = 1;
          b ? ok(b) : no(Error("No se pudo crear esta página."));
        },
        "image/jpeg",
        0.92,
      ),
    );
  }
  return { heading, photo, prose, finish, path, tape, sketch, flourish };
}
// Cajas en la cuadrícula A4. El texto sobrante continúa en otra hoja.
function layout(s, k, n, text) {
  const wide = [90, 342, 1060, 1255];
  if (!n) return [[], [wide]];
  if (k === 1) {
    s.flourish(270, 1465);
    return [[[616, 348, 555, 1214]], [[82, 354, 495, 1080]]];
  }
  if (k === 2) {
    s.tape(265, 344, 166, gold, -0.15);
    if (text.length < 70) s.flourish(545, 1370);
    return [
      [
        [465, 342, 385, 642],
        [850, 344, 330, 430],
        [823, 842, 344, 650],
        ...(n === 4 ? [[70, 946, 382, 645]] : []),
      ],
      [
        [86, 382, 347, 535],
        [n === 4 ? 475 : 90, 1040, n === 4 ? 314 : 686, 555],
      ],
    ];
  }
  if (k === 3) {
    s.path("M521 458C782 470 336 850 692 882M675 963Q412 1014 563 1330", teal, 3);
    if (text.length < 70) s.flourish(863, 1388);
    return [
      [[68, 334, 467, 402], [695, 774, 475, 404], ...(n === 3 ? [[65, 1214, 480, 382]] : [])],
      [
        [704, 369, 449, 353],
        [82, 785, 425, 390],
        [594, 1233, 566, 365],
      ],
    ];
  }
  if (k === 4) {
    const cols = n > 4 ? 3 : 2,
      rows = Math.ceil(n / cols),
      height = (text ? 900 : 1230) / rows,
      width = 1100 / cols;
    if (text && text.length < 55) s.sketch(855, 1410, 1.3);
    return [
      Array.from({ length: n }, (_, i) => [
        70 + (i % cols) * width,
        343 + Math.floor(i / cols) * height,
        width,
        height,
      ]),
      [[90, 1276, 1060, 342]],
    ];
  }
  if (!text && n === 1) return [[[66, 336, 1108, 1240]], []];
  if (text.length < 75 && n === 1) s.sketch(772, 1365, 1.6);
  return [
    [[66, 336, 1108, 746], ...(n === 2 ? [[828, 1120, 340, 434]] : [])],
    [[92, 1140, n === 2 ? 690 : 1050, 465]],
  ];
}
export async function renderBook(t, j) {
  const fonts = await Promise.all([
    document.fonts.load("44px Caveat"),
    document.fonts.load("700 116px Caveat"),
  ]);
  check(
    fonts.every((a) => a.length),
    "No se pudo cargar la tipografía. Vuelve a preparar la aplicación sin conexión.",
  );
  const days = [...j.days]
    .filter((d) => d.text || d.photos.length)
    .sort((a, b) => (a.date || "z").localeCompare(b.date || "z"));
  const rand = generator(j.seed),
    decor = generator(j.seed + "-art"),
    m = t.master,
    pages = [];
  const cover = sheet(decor);
  cover.heading(m.title, fmt(m.start_date) + " — " + fmt(m.end_date), true);
  const photos = days.flatMap((d) => d.photos);
  if (photos.length) await cover.photo(photos[0], [68, 518, 1104, 846], 0);
  else cover.sketch(308, 967, 3);
  for (let i = 1; i < Math.min(3, photos.length); i++)
    await cover.photo(photos[i], [535 + (i - 1) * 320, 1336, 312, 319], i);
  pages.push({ type: 0, blob: await cover.finish(0) });
  for (const day of days) {
    let text = day.text,
      index = 0;
    while (text || index < day.photos.length) {
      const s = sheet(decor),
        left = day.photos.length - index,
        k = templateFor(left, !!text, rand),
        n = Math.min(left, k === 4 ? 6 : 4);
      const [frames, boxes] = layout(s, k, n, text);
      s.heading(
        day.date ? selected(m, t.personal, day.date)?.city || m.city : "Recuerdos",
        day.date ? fmt(day.date) : "Sin fecha",
        false,
      );
      const before = text;
      for (const box of boxes) text = s.prose(text, box);
      for (let i = 0; i < frames.length; i++) await s.photo(day.photos[index++], frames[i], i);
      pages.push({
        type: k,
        used: before.length - text.length,
        photos: frames.length,
        blob: await s.finish(pages.length),
      });
    }
  }
  return pages;
}
// PDF 1.4 con las mismas páginas JPEG de la vista previa, sin depender del diálogo de impresión.
export function pdf(pages) {
  const chunks = [],
    offsets = [0];
  let length = 0;
  const put = (s) => {
    const b = typeof s === "string" ? bytes(s) : s;
    length += b.size ?? b.length;
    chunks.push(b);
  };
  const obj = (id, s) => {
    offsets[id] = length;
    put(id + " 0 obj\n" + s + "\n");
  };
  put("%PDF-1.4\n%âãÏÓ\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  obj(
    2,
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pages.map((_, i) => 3 + i * 3 + " 0 R").join(" ") +
      "] >>\nendobj",
  );
  pages.forEach(({ blob }, i) => {
    const id = 3 + i * 3,
      draw = "q 595.276 0 0 841.89 0 0 cm /P Do Q\n";
    obj(
      id,
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /P " +
        (id + 1) +
        " 0 R >> >> /Contents " +
        (id + 2) +
        " 0 R >>\nendobj",
    );
    obj(
      id + 1,
      "<< /Type /XObject /Subtype /Image /Width " +
        W +
        " /Height " +
        H +
        " /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length " +
        blob.size +
        " >>\nstream",
    );
    put(blob);
    put("\nendstream\nendobj\n");
    obj(id + 2, "<< /Length " + draw.length + " >>\nstream\n" + draw + "endstream\nendobj");
  });
  const start = length;
  put("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  offsets.slice(1).forEach((n) => put(String(n).padStart(10, "0") + " 00000 n \n"));
  put("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF");
  return new Blob(chunks, { type: "application/pdf" });
}
