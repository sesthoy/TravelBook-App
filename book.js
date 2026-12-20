import { selected, dates } from "./model.js";
import { dataURL } from "./files.js";
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const css = `
body{margin:0;background:#f4f3ef;color:#173e43;font:17px/1.6 Georgia,serif;overflow-wrap:anywhere}
main{max-width:760px;margin:auto;background:white;padding:5%}
header{padding:42px 5%;border-bottom:2px solid #bd8450;text-align:center}header img{max-height:48vh;margin:28px auto}
h1{font-size:clamp(34px,7vw,60px);line-height:1.04}
h2{font-size:32px;border-bottom:1px solid #bd8450;padding-bottom:8px}
h3{font-size:24px;margin:6px 0}
small{font:600 12px system-ui;letter-spacing:1.3px;text-transform:uppercase;color:#925931}
header small{color:#925931}
article{margin:28px 0;break-inside:avoid}
img{width:100%;max-height:430px;object-fit:contain;display:block;margin:16px auto}
blockquote{border-left:3px solid #bd8450;padding-left:15px;margin-left:0;color:#176e66;font-size:1.13em;white-space:pre-wrap;font-style:italic}
section{margin:44px 0}h2,h3,small{break-after:avoid}
@media print{body{background:white}main{padding:0}header{break-after:page;print-color-adjust:exact}section{break-before:page;margin-top:0}img{max-height:110mm}}
@page{size:A4;margin:18mm;@bottom-center{content:counter(page);font:10pt Georgia;color:#667775}}`;
export async function makeBook(t, opts) {
  const { master: m, personal: p } = t;
  const used = new Set(),
    shown = new Set(),
    chapters = new Map();
  const add = (date, v) => {
    if (!chapters.has(date)) chapters.set(date, []);
    chapters.get(date).push(v);
  };
  for (const date of dates(m)) {
    const d = selected(m, p, date);
    for (const a of d.activities) {
      const place = m.places.find((x) => x.id === a.place);
      if (p.log[a.id] || p.skipped.includes(a.id) || a.status === "cancelled") continue;
      if (a.status !== "done" && !p.visited.includes(a.id)) continue;
      add(date, {
        ...a,
        title: d.title,
        note: place?.note,
        intro: d.subtitle,
        done: a.status === "done" || p.visited.includes(a.id),
      });
    }
  }
  for (const [id, visit] of Object.entries(p.log)) add(visit.date, { ...visit, id, done: true });
  async function memory(memo) {
    if (!memo || used.has(memo.key)) return "";
    used.add(memo.key);
    return (
      (opts.photos && memo.photo
        ? '<img alt="Fotografía personal" src="' + (await dataURL(memo.photo)) + '">'
        : "") + (opts.comments && memo.text ? "<blockquote>" + esc(memo.text) + "</blockquote>" : "")
    );
  }
  let body = "",
    count = 0;
  for (const [date, visits] of [...chapters].sort(([a], [b]) => a.localeCompare(b))) {
    visits.sort((a, b) => a.time.localeCompare(b.time));
    const names = [...new Set(visits.map((v) => v.title))];
    const route = visits.filter((v) => v.done).map((v) => v.name);
    count += route.length;
    body +=
      "<section><small>" +
      esc(date) +
      "</small><h2>" +
      esc(names.join(" · ")) +
      "</h2><p>" +
      esc(
        visits.find((v) => v.intro)?.intro ||
          "Una jornada en " + m.city + " · " + route.length + " visitas",
      ) +
      "</p>" +
      (route.length ? "<p>" + esc(route.join(" → ")) + "</p>" : "");
    for (const v of visits) {
      if (shown.has(v.id)) continue;
      shown.add(v.id);
      const memo = t.mem.find((x) => x.key === "activity:" + v.id);
      body +=
        "<article><small>" +
        esc(v.time) +
        (v.done ? " · Realizada" : " · Prevista, sin confirmar") +
        "</small><h3>" +
        esc(v.name) +
        "</h3>" +
        (opts.culture && v.note ? "<p>" + esc(v.note.slice(0, 420)) + "</p>" : "") +
        (await memory(memo)) +
        "</article>";
    }
    body += "</section>";
  }
  let rest = "";
  for (const memo of t.mem) {
    const html = await memory(memo);
    if (html)
      rest +=
        "<article><small>" +
        esc(memo.date) +
        "</small><h3>" +
        esc(memo.name) +
        "</h3>" +
        html +
        "</article>";
  }
  if (rest) body += "<section><h2>Otros recuerdos</h2>" + rest + "</section>";
  if (opts.diary && p.notes.length)
    body +=
      "<section><h2>Mi diario</h2>" +
      p.notes
        .toSorted((a, b) => a.date.localeCompare(b.date))
        .map(
          (n) =>
            "<article><small>" +
            esc(n.date) +
            " · " +
            esc(n.rating) +
            "</small><h3>" +
            esc(n.place) +
            "</h3><blockquote>" +
            esc(n.text) +
            "</blockquote></article>",
        )
        .join("") +
      "</section>";
  const cover = t.mem.find((x) => x.key === opts.cover)?.photo;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title><style>${css}</style></head><body><main><header><small>TravelBook · Cuadernos de viaje</small><h1>${esc(opts.title)}</h1><p>${esc(m.start_date)} — ${esc(m.end_date)}</p>${cover ? '<img alt="Portada" src="' + (await dataURL(cover)) + '">' : ""}<p>${esc(opts.subtitle)}</p><p>${count} visitas realizadas</p></header>${body}</main></body></html>`;
}
