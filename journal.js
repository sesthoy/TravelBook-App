import {
  S,
  h,
  head,
  btn,
  card,
  title,
  muted,
  notice,
  controls,
  page,
  back,
  refresh,
  ask,
  change,
  settled,
  run,
  download,
  strip,
  dayLabel,
  today,
  tiny,
  tell,
  icon,
} from "./ui.js";
import { validDate, selected, check, uid } from "./model.js";
import { optimize, dataURL, fromURL } from "./files.js";
import { image, limits } from "./personal.js";
import { renderBook, pdf } from "./scrapbook.js";

const legacyKey = (k) => /^(activity|place|note):/.test(k);
function day(j, date) {
  let d = j.days.find((x) => x.date === date);
  if (!d) {
    d = { date, text: "", photos: [], sources: [] };
    j.days.push(d);
  }
  return d;
}
// Lectura no destructiva. El primer cambio guarda la proyección junto al viaje.
export function journal(t) {
  if (t.journal) return t.journal;
  const j = { seed: t.master.id, days: [] };
  const add = (x, ref) => {
    const date = typeof x.date === "string" ? x.date.slice(0, 10) : "",
      d = day(j, validDate(date) ? date : "");
    const text = [x.name || x.place, x.rating, x.text].filter(Boolean).join("\n");
    d.text += [d.text && text ? "\n\n" : "", text].join("");
    d.sources.push(
      JSON.stringify({
        ref: ref || "",
        date: x.date || "",
        id: x.id || "",
        updated: x.updated || "",
        name: x.name || x.place || "",
        rating: x.rating || "",
      }),
    );
    if (x.photo) d.photos.push(x.photo);
  };
  for (const x of t.personal.notes) add(x, x.ref || x.id);
  for (const x of t.mem) add(x, x.key);
  for (const [k, v] of Object.entries(t.personal.drafts))
    if (legacyKey(k) && (v.values?.text || v.values?.place || v.values?.rating)) add(v.values, k);
  return j;
}
export function size(j) {
  return j.days.reduce(
    (n, d) => n + new TextEncoder().encode(d.text).length + d.photos.reduce((a, b) => a + b.size, 0),
    0,
  );
}
export async function packJournal(j) {
  return {
    seed: j.seed,
    days: await Promise.all(
      j.days.map(async (d) => ({ ...d, photos: await Promise.all(d.photos.map(dataURL)) })),
    ),
  };
}
export async function readJournal(j) {
  check(
    typeof j?.seed === "string" &&
      j.seed.length <= 160 &&
      Array.isArray(j.days) &&
      j.days.length <= 10000,
  );
  let photoCount = 0;
  const seen = new Set(),
    days = [];
  for (const x of j.days) {
    check(
      (validDate(x.date) || x.date === "") &&
        !seen.has(x.date) &&
        typeof x.text === "string" &&
        Array.isArray(x.sources) &&
        x.sources.every((v) => typeof v === "string") &&
        Array.isArray(x.photos) &&
        (photoCount += x.photos.length) <= 10000,
    );
    seen.add(x.date);
    days.push({
      date: x.date,
      text: x.text,
      sources: x.sources,
      photos: await Promise.all(x.photos.map((v) => fromURL(v, true))),
    });
  }
  return { seed: j.seed, days };
}
function clearLegacy(t) {
  t.mem = [];
  t.personal.notes = [];
  for (const k of Object.keys(t.personal.drafts)) if (legacyKey(k)) delete t.personal.drafts[k];
}
function write(date, fn) {
  return change((t) => {
    const j = journal(t);
    if (!t.journal) {
      // Verificar la proyección antes de sustituir el legado en la misma transacción.
      const photos = j.days.flatMap((d) => d.photos);
      check(
        t.mem.every((m) => !m.photo || photos.includes(m.photo)) &&
          [...t.personal.notes, ...t.mem].every(
            (m) => !m.text || j.days.some((d) => d.text.includes(m.text)),
          ),
        "No se pudo migrar. Conserva una copia privada antes de continuar.",
      );

      clearLegacy(t);
    }
    fn(day(j, date));
    t.journal = j;
    limits(t);
  });
}
const finalAllowed = () => today() > S.m.end_date;
let exported;
function requireFinal() {
  check(finalAllowed(), "El cuaderno definitivo estará disponible al día siguiente del viaje.");
}
function clearScreen() {
  requireFinal();
  check(exported === S.t);
  const t = S.t,
    j = journal(t);
  return [
    head("¿Quieres liberar espacio?", t.master.title),
    muted(
      "Solo si has guardado y comprobado el PDF. Las fotos originales, el PDF y las copias externas anteriores se conservan.",
    ),
    card(
      title("Espacio recuperable"),
      muted(
        j.days.reduce((n, d) => n + d.photos.length, 0) +
          " fotografías y " +
          j.days.filter((d) => d.text).length +
          " entradas",
      ),
      title(size(j).toLocaleString("es") + " bytes de texto y fotos"),
    ),
    btn("Conservar mi blog", back, "primary"),
    btn(
      "Borrar blog y liberar espacio",
      async () => {
        if (
          !(await ask(
            "Borrado definitivo",
            "Se eliminarán los textos y fotos del blog de este viaje, incluidos los recuerdos anteriores. Esta acción no se puede deshacer.",
            "Borrar definitivamente",
          ))
        )
          return;
        requireFinal();
        check(exported === t);
        check(S.t === t, "El viaje ha cambiado. Revisa el blog.");
        await change((x) => {
          check(x.revision === t.revision);
          clearLegacy(x);
          delete x.journal;
        });
        S.blogDay = null;
        S.nav(0);
        page(blog);
        tell("Blog eliminado de este dispositivo.");
      },
      "danger",
    ),
  ];
}
async function confirmPDF() {
  await settled();
  const t = S.t;
  requireFinal();
  check(exported === t, "Genera y guarda el PDF del blog actual.");
  check(size(journal(t)) > 0, "Tu blog está vacío.");
  if (
    await ask(
      "¿Has guardado y abierto el PDF?",
      "Comprueba que se leen los textos y se ven todas tus fotografías antes de continuar.",
      "Sí, lo he comprobado",
    )
  ) {
    check(t === S.t);
    page(clearScreen);
  }
}
async function preview(final = false) {
  if (final) requireFinal();
  await settled();
  const t = S.t,
    j = journal(t);
  check(size(j) > 0, "Escribe en tu diario o elige fotos antes de crear el cuaderno.");
  const box = h("div", "stack", muted("Preparando las páginas en este dispositivo…"));
  page(() => [head("Mi cuaderno de viaje", t.master.title), box]);
  let pages;
  try {
    pages = await renderBook(t, j);
  } catch (e) {
    box.replaceChildren(
      notice("No se pudo crear el cuaderno. Tu blog sigue guardado. Vuelve y revisa las fotos."),
    );
    throw e;
  }
  if (!box.isConnected) return;
  if (t !== S.t) {
    box.replaceChildren(notice("El viaje ha cambiado. Vuelve al blog y genera el cuaderno de nuevo."));
    return;
  }
  const proof = pages.map((p, i) => {
    const a = image(p.blob, i ? "Página " + i : "Portada");
    a.className = "proof";
    return a;
  });
  if (!final) {
    box.replaceChildren(muted("Vista previa temporal"), ...proof);
    return;
  }
  requireFinal();
  const file = pdf(pages);
  const saved = btn("Ya he guardado el PDF", confirmPDF, "", { hidden: true });
  const name = t.master.title.replace(/[^\p{L}\p{N} -]/gu, "_") + " · Cuaderno de viaje.pdf";
  box.replaceChildren(
    btn(
      "Guardar PDF",
      () => {
        requireFinal();
        check(S.t === t);
        download(name, file, "application/pdf");
        exported = t;
        saved.hidden = false;
      },
      "primary",
    ),
    h(
      "details",
      "panel",
      h("summary", "", "Otras opciones"),
      btn("Guardar cuaderno HTML", async () => {
        requireFinal();
        check(S.t === t);
        const images = await Promise.all(
          pages.map(async (p) => '<img alt="Página" src="' + (await dataURL(p.blob)) + '">'),
        );
        download(
          "Cuaderno.html",
          '<!doctype html><meta charset="utf-8"><title>Cuaderno de viaje</title><style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:100%;max-width:210mm;margin:auto;break-after:page}</style>' +
            images.join(""),
          "text/html",
        );
      }),
    ),
    saved,
    ...proof,
  );
}
function days(t, j) {
  const dates = [];
  for (let n = Date.parse(t.master.start_date); n <= Date.parse(t.master.end_date); n += 86400000)
    dates.push(new Date(n).toISOString().slice(0, 10));
  return [...new Set([...dates, ...j.days.map((d) => d.date).filter(Boolean)])].sort();
}
export function blog() {
  const t = S.t,
    j = journal(t),
    dates = days(t, j);
  const date = S.blogDay ?? (dates.includes(today()) ? today() : dates[0]);
  S.blogDay = date;
  const d = j.days.find((x) => x.date === date) || { text: "", photos: [] };
  const text = h("textarea", {
    value: d.text,
    placeholder: "Escribe aquí tu día…",
    ariaLabel: "Mi diario",
  });
  const msg = tiny("Guardado automático en este dispositivo");
  text.oninput = run(async () => {
    const value = text.value;
    msg.textContent = "Guardando…";
    try {
      await write(date, (x) => (x.text = value));
      if (value === text.value) {
        msg.textContent = "Guardado automáticamente";
        const later = document.querySelector("#later");
        if (later) later.hidden = exported !== S.t;
      }
    } catch (e) {
      msg.textContent = "No se guardó. Copia el texto antes de salir.";
      throw e;
    }
  });
  const input = h("input", { hidden: true, type: "file", accept: "image/*", multiple: true });
  input.onchange = run(async () => {
    const photos = [];
    msg.textContent = "Preparando fotos…";
    try {
      for (const f of input.files) photos.push(await optimize(f));
      if (!input.isConnected) return;
      await write(date, (x) => x.photos.push(...photos));
      refresh();
    } finally {
      msg.textContent = "Guardado automático en este dispositivo";
    }
  });
  const manage = async (i) => {
    const move = async (delta) => {
      if (!delta && !(await ask("Quitar foto", "El original de la galería se conserva.", "Quitar")))
        return;
      await write(date, (x) => {
        const [photo] = x.photos.splice(i, 1);
        if (delta) x.photos.splice(i + delta, 0, photo);
      });
      refresh();
    };
    const dialog = document.querySelector("dialog");
    const action = (n, v) => btn(n, () => dialog.close(v));
    await ask(
      "Foto " + (i + 1),
      [
        image(d.photos[i], "Foto seleccionada"),
        controls(
          i > 0 && action("Anterior", "prev"),
          i < d.photos.length - 1 && action("Siguiente", "next"),
          action("Quitar", "remove"),
        ),
      ],
      "Cerrar",
      false,
    );
    const val = dialog.returnValue;
    if (["prev", "next", "remove"].includes(val))
      await move(val === "prev" ? -1 : val === "next" ? 1 : 0);
  };
  return [
    head("Mi blog", t.master.title + " · Solo para ti"),
    strip(dates, date, (v) => {
      S.blogDay = v;
      refresh(true);
    }),
    j.days.some((x) => !x.date) &&
      btn("Recuerdos sin fecha", () => {
        S.blogDay = "";
        refresh(true);
      }),
    card(
      h(
        "div",
        "",
        h("h2", "", date ? dayLabel(date) : "Recuerdos sin fecha"),
        tiny(selected(t.master, { plans: {} }, date)?.title || ""),
      ),
      h("label", "", "Mi diario", text),
      msg,
    ),
    card(
      h("h2", "", "Fotos del día"),
      d.photos.length > 0 &&
        h(
          "div",
          "photo-grid",
          d.photos.map((f, i) => btn(image(f, "Foto " + (i + 1)), () => manage(i), "photo")),
        ),
      input,
      btn([icon("folder"), "Seleccionar fotos del móvil"], () => input.click(), "secondary"),
    ),
    btn("Previsualizar cuaderno", () => preview(), finalAllowed() ? "secondary" : "primary"),
    finalAllowed() && btn("Crear mi cuaderno de viaje", () => preview(true), "primary"),
    finalAllowed() &&
      exported === t &&
      btn("Ya he guardado el PDF", confirmPDF, "inline", { id: "later" }),
  ];
}
