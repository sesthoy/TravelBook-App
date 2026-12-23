import { packJournal, readJournal } from "./journal.js";
import { reservedCode, hash, verify, requireOwner, profile } from "./identity.js";
export { hash };
import { tell } from "./ui.js";
import {
  master,
  parse,
  check,
  object,
  safeKey,
  validDate,
  entry,
  changes,
  replace,
  selected,
  emptyPersonal,
  MB,
} from "./model.js";
import {
  S,
  h,
  ask,
  save,
  change,
  download,
  canShareFile,
  notice,
  settled,
  card,
  btn,
  controls,
  refresh,
  muted,
} from "./ui.js";
import { bytes, base64, decode, zip, unzip, dataURL, fromURL } from "./files.js";
import { problem, readBackup, readTrip, validateTrip } from "./incoming.js";
import { limits } from "./personal.js";
const format = "travelbook-update";
// Firma los bytes UTF-8 de una tupla fija, incluido el JSON exacto como cadena.
const message = (w) =>
  JSON.stringify([
    w.format,
    w.version,
    w.algorithm,
    w.id,
    w.content_version,
    w.pub,
    w.sha256,
    w.payload,
  ]);
// V3. El código confirma esta revisión concreta. No cifra el contenido.
function randomCode() {
  const b = new Uint16Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= 60000);
  return String(b[0] % 10000).padStart(4, "0");
}
const confirmation = (w, code) =>
  hash(JSON.stringify([w.format, w.version, w.kind, w.id, w.content_version, w.nonce, w.sha256, code]));
export async function distribution(input, initial = false) {
  const m = master(input);
  const payload = JSON.stringify(m);
  const file = {
    format,
    version: 3,
    kind: initial ? "trip" : "update",
    id: m.id,
    content_version: m.content_version,
    payload,
    sha256: await hash(payload),
  };
  let code = initial ? "" : randomCode();
  while (!initial && (await reservedCode(code))) code = randomCode();
  if (!initial) {
    file.nonce = crypto.randomUUID();
    file.confirmation = await confirmation(file, code);
  }
  check(
    bytes(JSON.stringify(file)).length <= 4 * MB,
    "El archivo supera 4 MiB. Reduce los documentos comunes.",
  );
  return { file, code };
}
export async function matches(w, code) {
  return (
    typeof code === "string" &&
    /^\d{4}$/.test(code) &&
    w.kind === "update" &&
    (await confirmation(w, code)) === w.confirmation
  );
}
const verified = new WeakMap();
export function confirmedUpdate(token, previous, next) {
  const approval = verified.get(token);
  verified.delete(token);
  return approval?.previous === previous && approval.payload === JSON.stringify(next.master);
}
export async function unpack(w) {
  if (w?.format !== format) return { m: validateTrip(w), pub: "" };
  if (![1, 2, 3].includes(w.version)) problem("version");
  if (typeof w.payload !== "string") problem("format");
  if (w.version >= 2 || w.sha256 != null) {
    if (!globalThis.crypto?.subtle?.digest) problem("crypto");
    let actual;
    try {
      actual = await hash(w.payload);
    } catch {
      problem("crypto");
    }
    if (w.sha256 !== actual) problem("integrity");
  }
  let payload;
  try {
    payload = parse(w.payload);
  } catch {
    problem("json");
  }
  const m = validateTrip(payload);

  if (w.version === 3) {
    if (w.id !== m.id || w.content_version !== m.content_version) problem("integrity");
    const update = w.kind === "update";
    if (!update && w.kind !== "trip") problem("format");
    if (Object.keys(w).length !== (update ? 9 : 7)) problem("format");
    if (update)
      check(
        typeof w.nonce === "string" &&
          /^[a-f0-9-]{36}$/.test(w.nonce) &&
          typeof w.confirmation === "string" &&
          /^[0-9a-f]{64}$/.test(w.confirmation),
      );
    return { m, pub: "", update };
  }
  if (w.version === 1) {
    check(
      Object.keys(w).every((k) => ["format", "version", "sha256", "payload"].includes(k)),
      "Envoltorio heredado incorrecto.",
    );
    return { m, pub: "" };
  }
  check(
    Object.keys(w).length === 9 &&
      w.algorithm === "ES256" &&
      m.id === w.id &&
      m.content_version === w.content_version &&
      typeof w.pub === "string" &&
      typeof w.signature === "string",
    "Metadatos incompatibles.",
  );
  check(
    w.signature === base64(decode(w.signature)) &&
      w.pub === base64(decode(w.pub)) &&
      (await verify(w.pub, w.signature, message(w))),
    "Firma no válida.",
  );
  return { m, pub: w.pub };
}
function newer(old, m) {
  if (m.content_version === old.master.content_version)
    throw Error("Ya tienes esta versión del viaje.");
  check(m.content_version > old.master.content_version, "Esta versión es anterior a la instalada.");
}
function travelerChanges(before, after) {
  const summary = [];
  const labels = {
    title: "Nombre",
    city: "Destino",
    start_date: "Inicio",
    end_date: "Fin",
    flights: "Vuelos",
    accommodation: "Alojamiento",
    places: "Lugares",
    sections: "Información del viaje",
    preparations: "Preparativos",
    common_docs: "Documentos comunes",
    description: "Descripción",
    cover: "Portada",
    timezone: "Zona horaria",
    currency: "Moneda",
    travellers: "Personas",
  };
  for (const [key, label] of Object.entries(labels))
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) summary.push(label);
  for (const date of new Set(after.days.map((d) => d.date))) {
    const old = selected(before, { plans: {} }, date),
      next = selected(after, { plans: {} }, date);
    if (old && next && old.id !== next.id)
      summary.push(date + " · " + old.city + " → " + next.city + " · Plan " + next.plan);
  }
  for (const d of after.days) {
    const prev = before.days.find((v) => v.id === d.id);
    if (JSON.stringify(prev) !== JSON.stringify(d)) {
      summary.push(d.date + " · " + d.title + " · " + d.city);
      const visits = new Map(prev?.activities.map((a) => [a.id, a]));
      for (const a of d.activities) {
        const previous = visits.get(a.id);
        if (previous && (previous.time !== a.time || previous.status !== a.status)) {
          summary.push(
            a.name +
              " · " +
              (a.status === "cancelled"
                ? "Cancelada"
                : previous.time !== a.time
                  ? previous.time + " → " + a.time
                  : "Estado actualizado"),
          );
        }
      }
    }
  }
  if (before.days.some((d) => !after.days.some((x) => x.id === d.id)))
    summary.push("Se ha retirado una jornada o alternativa.");
  return muted(summary.length ? summary.join(" · ") : "Revisión del viaje");
}
export async function receive(file, own = false) {
  if (!file) return;
  check(profile(), "Elige primero tu perfil.");
  const raw = await readTrip(file);
  let m, pub, update;
  try {
    ({ m, pub, update } = await unpack(raw));
  } catch (e) {
    if (e instanceof Error && /\(TB-[A-Z]+\)$/.test(e.message)) throw e;
    problem(raw?.version === 2 ? "integrity" : "format");
  }
  if (!globalThis.crypto?.randomUUID || (update && typeof structuredClone !== "function"))
    problem("browser");
  if (own) {
    await requireOwner();
    check(!raw.format, "Selecciona el documento maestro JSON.");
  }
  await settled();
  const old = S.library.get(m.id);
  if (own && old?.master.common_docs && !m.common_docs)
    m = master({ ...m, common_docs: old.master.common_docs });
  if (update) {
    check(old, "Esta actualización requiere el viaje original. Pide primero el archivo del viaje.");
    check(
      S.id === m.id,
      "La actualización es de otro viaje. Ábrelo en Mis viajes antes de aplicar cambios.",
    );
  }
  const authorEdit = !!old && own;
  if (old) {
    newer(old, m);
    check(
      update || authorEdit,
      S.admin && !raw.format
        ? "Este viaje ya existe. Para revisar el maestro selecciona Importar maestro."
        : "Este viaje ya existe. Pide el archivo de actualización con su código.",
    );
  }
  const code =
    update &&
    h("input", {
      inputMode: "numeric",
      maxLength: 4,
      autocomplete: "off",
      placeholder: "Cuatro cifras",
    });
  const body = [
    h("h3", "", m.title + " · V" + m.content_version),
    old
      ? travelerChanges(old.master, m)
      : muted(m.start_date + " — " + m.end_date + " · " + m.places.length + " lugares"),
    authorEdit &&
      h(
        "details",
        "",
        h("summary", "", "Ver diferencias"),
        changes(old.master, m).map((line) => muted(line)),
      ),
    old && (old.pending || Object.keys(old.personal.drafts).length)
      ? notice(
          "Hay cambios locales o borradores. La versión anterior se guardará en el historial y conservarás los borradores.",
        )
      : null,
    old
      ? muted("Se conservan tus datos personales.")
      : muted("Abre solo viajes de una fuente de confianza."),
    update && h("label", "", "Código de actualización", code),
  ];
  if (
    !(await ask(
      old ? "Recibir cambios" : own ? "Importar maestro" : "Recibir mi viaje",
      body,
      old ? "Aplicar cambios" : own ? "Importar" : "Recibir",
      true,
      own,
    ))
  )
    return;
  const token = {};
  if (update) {
    check(await matches(raw, code.value), "Código incorrecto. Tus datos no han cambiado.");
    verified.set(token, { previous: old, payload: JSON.stringify(m) });
  }
  if (own) await requireOwner();
  const t = old ? structuredClone(old) : entry(m);
  if (old) replace(t, m, authorEdit ? old.pending + 1 : 0);
  else if (pub) t.trust = await hash(pub);
  await save(old, t, token);
  S.activate(m.id);
  tell(old ? "Viaje actualizado. Se conservan tus recuerdos." : "Viaje importado.");
}
const warning =
  "El contenido común no está cifrado. Revisa textos y enlaces para evitar compartir códigos, reservas privadas o datos personales.";
export async function exportMaster(m) {
  check(m.id === S.id);
  await requireOwner(S.t);
  if (
    await ask(
      "Exportar documento maestro",
      warning + " Se excluyen todos los archivos adjuntos.",
      "Descargar",
      true,
      true,
    )
  ) {
    const common = master(m);
    delete common.common_docs;
    download(
      m.id + "_V" + m.content_version + ".json",
      JSON.stringify(common, null, 2),
      "application/json",
      null,
      true,
    );
  }
}
export function whatsapp(m, code = "", summary = "", filename = "TravelBook") {
  const clean = (s) => s.replace(/[\r\n*]+/g, " ").trim();
  const title = "🧭 *" + clean(m.title) + "*";
  if (code)
    return [
      title + " · Actualización",
      clean(summary).slice(0, 220),
      "Guarda el adjunto " + filename + " en Archivos o Descargas sin abrirlo.",
      "En TravelBook, entra en Ajustes → *Recibir viaje o cambios* y selecciona el archivo.",
      "PIN para este archivo: *" + code + "*",
      "Se conservan tus datos personales.",
    ]
      .filter(Boolean)
      .join("\n");
  return [
    title,
    m.start_date + " — " + m.end_date,
    "https://sesthoy.github.io/TravelBook-App/",
    "iPhone · Abre el enlace en Safari → Compartir → Añadir a pantalla de inicio.",
    "Android · Abre el enlace en Chrome → Menú → Instalar o Añadir a pantalla de inicio.",
    "Descarga el adjunto " +
      filename +
      " sin abrirlo. En iPhone, Compartir → Guardar en Archivos. En Android, busca en Descargas o Documentos. Abre la app instalada, elige *Soy VIAJERO*, pulsa *Recibir mi viaje* y selecciona el archivo.",
    "Si tu teléfono ofrece Compartir → TravelBook, también puedes usarlo.",
    "No necesitas PIN inicial ni cuenta de GitHub. El archivo incluye solo el viaje y los documentos comunes.",
  ].join("\n");
}
export async function prepareUpdate(initial = false) {
  const t = S.t;
  await requireOwner(t);
  if (
    !(await ask(
      initial ? "Compartir viaje" : "Preparar actualización",
      warning,
      "Preparar archivo",
      true,
      true,
    ))
  )
    return;
  const { file: w, code } = await distribution(t.master, initial);
  const base =
    (/\d{4}/.test(t.master.title)
      ? t.master.title
      : t.master.days[0].city + " " + t.master.start_date.slice(0, 4)
    )
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .slice(0, 65) || "VIAJE";
  const file = new File(
    [JSON.stringify(w)],
    "TravelBook_" +
      base +
      (initial ? "_viaje" : "_cambios") +
      "_V" +
      String(w.content_version).padStart(2, "0") +
      ".json",
    {
      type: "application/json",
    },
  );
  const previous = t.history.at(-Math.max(t.pending, 1));
  const status = muted("");
  const summary = !initial && previous ? travelerChanges(previous, t.master) : null;
  const messageText = whatsapp(t.master, code, summary?.textContent, file.name);
  const textBox = h("textarea", {
    readOnly: true,
    rows: 6,
    value: messageText,
    ariaLabel: "Mensaje para WhatsApp",
  });
  const box = card(
    h("h3", "", t.master.title + " · V" + w.content_version),
    !initial && (summary || muted("Planificación completa")),
    !initial && [
      h("label", "", "Código de actualización", h("strong", { className: "update-code" }, code)),
      btn("Copiar código", async () => {
        try {
          await navigator.clipboard.writeText(code);
          status.textContent = "Código copiado.";
        } catch {
          status.textContent = "Mantén pulsado el código para copiarlo.";
        }
      }),
      muted("Envía el archivo y comunica este código al grupo por WhatsApp."),
    ],
    textBox,
    btn("Copiar mensaje para WhatsApp", async () => {
      await requireOwner();
      try {
        await navigator.clipboard.writeText(messageText);
        status.textContent = "Mensaje copiado.";
      } catch {
        textBox.select();
        status.textContent = "Copia el texto seleccionado.";
      }
    }),
    btn("Descargar mensaje (.txt)", async () => {
      await requireOwner();
      const url = URL.createObjectURL(new Blob([messageText], { type: "text/plain;charset=utf-8" }));
      const a = h("a", {
        href: url,
        download: "WhatsApp_" + base + (initial ? "_inicial" : "_actualizacion") + ".txt",
      });
      box.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = "Comprueba el archivo de texto en Descargas.";
    }),
    status,
    muted(
      "Si no puedes compartir directamente, descarga el archivo y adjúntalo en WhatsApp como Documento.",
    ),
  );
  box.classList.add("admin-group");
  async function ready() {
    if (S.t === t) {
      await change((x) => {
        x.pending = 0;
      });
      refresh();
      if (!document.querySelector("dialog").open) document.querySelector("main").prepend(box);
    }
  }
  function saveFile() {
    document.querySelector("dialog").close();
    download(file.name, file, "application/json", ready, true);
    document.querySelector("main").prepend(box);
    box.querySelector(".delivery")?.remove();
  }
  const share = canShareFile(file);
  box.append(
    h(
      "div",
      "controls delivery",
      btn(
        initial ? "Compartir viaje" : "Compartir actualización",
        async () => {
          if (!share) return saveFile();
          try {
            await navigator.share({ files: [file] });
            await ready();
            status.textContent = "Comprueba el envío en WhatsApp.";
          } catch {
            status.textContent = "Envío cancelado o no compatible. Puedes descargar el archivo.";
          }
        },
        "primary",
      ),
      share && btn("Descargar archivo de viaje", saveFile),
    ),
  );
  await ask(
    initial ? "Viaje listo para compartir" : "Actualización lista para compartir",
    box,
    "Cerrar",
    false,
    true,
  );
}
function validatePersonal(p) {
  const list = (a, test) => Array.isArray(a) && a.length <= 10000 && a.every(test);
  const str = (x) => typeof x === "string" && x.length <= 50000;
  const dictionary = (v, test) =>
    object(v) && Object.entries(v).every(([k, x]) => safeKey(k) && test(x));
  for (const k of ["visited", "skipped", "favs"]) check(list(p[k], (x) => str(x) && safeKey(x)));
  check(
    list(
      p.notes,
      (n) =>
        object(n) &&
        str(n.id) &&
        str(n.date) &&
        str(n.place) &&
        str(n.text) &&
        str(n.rating ?? "") &&
        str(n.ref ?? ""),
    ),
  );
  check(dictionary(p.plans, str) && dictionary(p.prep, (x) => typeof x === "boolean"));
  check(
    dictionary(
      p.log,
      (x) => object(x) && validDate(x.date) && [x.time, x.name, x.title, x.note].every(str),
    ),
  );
  check(
    dictionary(
      p.drafts,
      (x) => object(x) && Number.isSafeInteger(x.version) && dictionary(x.values, str),
    ),
  );
}
export async function backupData(t) {
  const { master: m, personal, history, pending, trust } = t;
  validatePersonal(personal);
  const b = {
    format: "travelbook-backup",
    version: 2,
    entry: { master: m, personal, history, pending, trust },
    docs: [],
    mem: [],
  };
  if (t.journal) {
    b.version = 3;
    b.journal = await packJournal(t.journal);
  }
  for (const { blob, ...rest } of t.docs) b.docs.push({ ...rest, data: await dataURL(blob) });
  for (const { photo, ...rest } of t.mem)
    b.mem.push({ ...rest, photo: photo ? await dataURL(photo) : "" });
  return zip(JSON.stringify(b));
}
export async function backup(t) {
  if (
    await ask(
      "Copia privada sin cifrar",
      "Contiene documentos, recuerdos, historial y borradores. No la envíes al grupo.",
      "Descargar ZIP",
    )
  )
    download(t.master.id + "_privado.zip", await backupData(t), "application/zip");
}
export async function restoreData(buf) {
  const b = unzip(buf);
  check(
    b?.format === "travelbook-backup" && [1, 2, 3].includes(b.version) && object(b.entry),
    "Copia incompatible.",
  );
  const e = b.entry,
    t = entry(e.master);
  check(Array.isArray(e.history) && e.history.length <= 10000 && object(e.personal));
  t.history = e.history.map(master);
  check(
    t.history.every(
      (x, i) =>
        x.id === t.master.id && x.content_version < (t.history[i + 1] || t.master).content_version,
    ),
    "Historial de otro viaje o versiones incorrectas.",
  );
  t.pending = e.pending ?? 0;
  check(Number.isSafeInteger(t.pending) && t.pending >= 0);
  t.trust = b.version >= 2 ? e.trust : "";
  check(typeof t.trust === "string" && (!t.trust || /^[a-f0-9]{64}$/.test(t.trust)));
  if (b.version >= 3)
    check(
      Object.keys(e.personal).every((k) => Object.prototype.hasOwnProperty.call(emptyPersonal(), k)),
      "Datos personales incompatibles.",
    );
  t.personal = { ...emptyPersonal(), ...e.personal };
  const p = t.personal;
  if (b.version === 1) {
    if (Array.isArray(p.prep))
      p.prep = Object.fromEntries(
        t.master.preparations.map((task, i) => ["task:" + task.name, p.prep[i] ?? task.done]),
      );
    for (const d of t.master.days)
      for (const a of d.activities)
        if (p.visited.includes(a.id))
          p.log[a.id] = { title: d.title, name: a.name, date: d.date, time: a.time, note: "" };
  }
  validatePersonal(p);
  check(Array.isArray(b.mem) && Array.isArray(b.docs) && b.mem.length <= 500 && b.docs.length <= 200);
  const keys = new Set(),
    ids = new Set();
  for (const x of b.mem) {
    check(
      object(x) &&
        [x.key, x.text, x.name, x.photo].every((v) => typeof v === "string") &&
        validDate(x.date) &&
        /^(activity|place):[\w-]+$/.test(x.key) &&
        !keys.has(x.key),
      "Recuerdo inválido o repetido.",
    );
    keys.add(x.key);
    t.mem.push({
      key: x.key,
      name: x.name,
      date: x.date,
      text: x.text,
      updated: x.updated,
      photo: x.photo ? await fromURL(x.photo, true) : null,
    });
  }
  for (const x of b.docs) {
    check(
      object(x) &&
        [x.id, x.name, x.category, x.ref ?? ""].every((v) => typeof v === "string") &&
        safeKey(x.id) &&
        x.id.length > 0 &&
        x.id.length <= 160 &&
        !ids.has(x.id),
      "Documento inválido o repetido.",
    );
    ids.add(x.id);
    const category = ["Vuelos", "Alojamiento", "Entradas", "Transporte", "Seguros", "Otros"].includes(
      x.category,
    );
    t.docs.push({
      id: x.id,
      name: x.name,
      category: category ? x.category : "Otros",
      ref: x.ref ?? (category ? "" : x.category),
      blob: await fromURL(x.data),
    });
  }
  if (b.version === 3) t.journal = await readJournal(b.journal);
  limits(t);
  return t;
}
export async function restore(file) {
  const t = await restoreData(await readBackup(file));
  await settled();
  const installed = S.library.get(t.master.id);
  if (installed) {
    check(
      !t.trust || !installed.trust || t.trust === installed.trust,
      "La copia pertenece a otro ADMIN.",
    );
    const p = installed.personal;
    check(
      !installed.docs.length &&
        !installed.mem.length &&
        !installed.journal?.days.length &&
        Object.values(p).every((v) => Object.keys(v).length === 0),
      "Ya hay datos personales en este viaje. Guárdalos antes de restaurar en un perfil vacío.",
    );
    if (
      !(await ask(
        "Recuperar mis datos",
        "Se añadirán los datos privados de tu copia al viaje recibido. Se conservará la planificación actual. Utiliza solo tu propio ZIP.",
        "Recuperar",
      ))
    )
      return;
    const merged = { ...installed, personal: t.personal, docs: t.docs, mem: t.mem, journal: t.journal };
    await save(installed, merged);
    S.activate(t.master.id);
    tell("Datos recuperados.");
    return;
  }
  if (
    await ask(
      "Recuperar copia privada",
      [
        t.master.title,
        notice("ZIP sin firma ni cifrado. Restaura únicamente una copia propia."),
        muted("Se recuperan tus datos personales y la planificación del viaje."),
      ],
      "Recuperar",
    )
  ) {
    await save(null, t);
    S.activate(t.master.id);
    tell("Copia privada recuperada en este dispositivo.");
  }
}
