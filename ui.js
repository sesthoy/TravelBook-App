import { authorized, requireOwner } from "./identity.js";
const paths = {
  left: '<path d="M15 5l-7 7 7 7"/>',
  moon: '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
  down: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  up: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  doc: '<path d="M5 2h10l4 4v16H5zM14 2v5h5M8 12h8m-8 4h6"/>',
  museum: '<path d="m2 8 10-6 10 6H2Zm3 3v7m5-7v7m4-7v7m5-7v7M2 21h20"/>',
  coffee: '<path d="M3 9h14v5a7 6 0 0 1-14 0ZM17 10h2a3 3 0 0 1-2 6M6 3l1 3m4-3 1 3"/>',

  home: '<path d="M3 10 12 3l9 7v11H3z M9 21v-8h6v8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  bag: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
  plane: '<path d="m3 12 18-8-7 17-3-7zM11 14 21 4"/>',
  ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v12"/>',
  train:
    '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14m-11 8-3 4m11-4 3 4M9 14h.1m6 0h.1"/>',
  cloud: '<path d="M7 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11-2 5 5 0 0 0 0 10z"/>',
  book: '<path d="M4 3h15v18H4zM8 3v18m4-13h4m-4 4h4"/>',
  folder: '<path d="M3 6h7l2 3h9v12H3z"/>',
  food: '<path d="M5 3v8a3 3 0 0 0 6 0V3M8 3v18M19 3c-4 3-4 10 0 10v8z"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 3 3 3 3-1 2 4 3-3 3 1 3-3-1-3 2-3-3-3-3 1-1-4z"/>',
  arrow: '<path d="m9 5 7 7-7 7"/>',
  heart: '<path d="M12 21 3 12C-1 5 8 1 12 7c4-6 13-2 9 5z"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
};
paths.external = '<path d="M5 19 19 5M6 5h13v13"/>';
import { commit } from "./db.js";
import { replace } from "./model.js";
export const S = {
  library: new Map(),
  get admin() {
    return authorized();
  },
  id: null,
  tab: 0,
  stack: [],
  get t() {
    return this.library.get(this.id);
  },
  get m() {
    return this.t?.master;
  },
  get p() {
    return this.t?.personal;
  },
};
export const $ = (s) => document.querySelector(s);
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (typeof props === "string") el.className = props;
  else Object.assign(el, props);
  el.append(...children.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
// Solo trazados estáticos del diseño aprobado. Los datos se insertan como texto.
function svg(markup) {
  const tmp = h("template");
  tmp.innerHTML = markup;
  return tmp.content.firstChild;
}

export const icon = (n) =>
  svg('<svg class="icon i-' + n + '" viewBox="0 0 24 24" aria-hidden="true">' + paths[n] + "</svg>");
export const card = (...x) => h("section", "panel stack", ...x),
  grid = (...x) => h("div", "grid", ...x),
  row = (...x) => h("div", "row", ...x),
  controls = (...x) => h("div", "controls", ...x),
  tiny = (x) => h("small", "tiny", x),
  muted = (x) => h("p", "muted", x),
  notice = (x) => h("p", "notice", x),
  head = (x, y) => h("div", "heading", h("h1", "", x), y && muted(y)),
  title = (x) => h("h3", "", x);
let timer,
  queue = Promise.resolve();
export function tell(text) {
  clearTimeout(timer);
  $("#status").textContent = text;
  timer = setTimeout(() => ($("#status").textContent = ""), 4700);
}
export function ask(label, body, ok = "Aceptar", cancel = true, admin = false) {
  const d = $("dialog");
  return new Promise((resolve) => {
    const yes = h(
      "button",
      {
        className:
          "btn " +
          (ok.startsWith("Eliminar") || ok.startsWith("Borrar")
            ? "danger"
            : admin
              ? "admin-only"
              : "primary"),
        onclick: () => d.close("yes"),
      },
      ok,
    );
    d.replaceChildren(
      h("h2", { id: "dialogTitle" }, label),
      h("div", "dialogBody", body),
      controls(
        cancel &&
          h(
            "button",
            { onclick: () => d.close("no") },
            typeof cancel === "string" ? cancel : "Cancelar",
          ),
        yes,
      ),
    );
    d.returnValue = "";
    d.onclose = () => {
      d.replaceChildren();
      resolve(d.returnValue === "yes");
    };
    d.showModal();
  });
}
export function fail(e) {
  const msg =
    e?.name === "QuotaExceededError"
      ? "Espacio insuficiente. No se pudo guardar. Exporta una copia y libera espacio."
      : e?.constructor === Error
        ? e.message
        : "No se pudo completar la operación. Comprueba el archivo, el espacio y los permisos.";
  if ($("dialog").open) tell(msg);
  else ask("No se pudo completar", msg, "Entendido", false);
}
export function run(fn) {
  return (...args) => {
    try {
      Promise.resolve(fn(...args)).catch(fail);
    } catch (e) {
      fail(e);
    }
  };
}
export function btn(label, fn, cls = "", attrs = {}) {
  return h(
    "button",
    {
      type: "button",
      className: !cls
        ? "btn plain"
        : ["danger", "primary", "secondary"].includes(cls)
          ? "btn " + cls
          : cls,
      onclick: run(fn),
      ...attrs,
    },
    label,
  );
}
export function adminBtn(label, fn, cls = "", attrs = {}) {
  if (!S.admin) return null;
  const button = btn(
    label,
    async (...args) => {
      await requireOwner();
      return fn(...args);
    },
    cls,
    attrs,
  );
  button.classList.add("admin-only");
  return button;
}
export function link(text, url, cls = "") {
  return h(
    "a",
    { className: "btn " + (cls || "plain"), href: url, target: "_blank", rel: "noopener noreferrer" },
    text,
  );
}
export const mapURL = (q, dir = false) =>
  "https://www.google.com/maps/" +
  (dir ? "dir/?api=1&destination=" : "search/?api=1&query=") +
  encodeURIComponent(q);
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: S.m.timezone });
export const dayLabel = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
export function select(name, items, value, onchange) {
  const input = h(
    "select",
    { name },
    items.map((x) => {
      const [key, label] = Array.isArray(x) ? x : [x, x];
      return h("option", { value: key, selected: key === value }, label);
    }),
  );
  if (onchange) input.onchange = run(() => onchange(input.value));
  return input;
}
export function field(label, name, value = "", type = "text", props = {}) {
  const input = Array.isArray(type)
    ? select(name, type, value)
    : h(type === "area" ? "textarea" : "input", {
        name,
        maxLength: 20000,
        ...(type === "area" ? {} : { type }),
        value,
        ...props,
      });
  return h("label", "", label, input);
}
export const toggle = (label, checked, fn, name = "") =>
  h(
    "label",
    "row adminline",
    h("input", { type: "checkbox", name, checked, onchange: run((e) => fn?.(e.target.checked)) }),
    label,
  );
export function refresh(top = false) {
  const y = scrollY;
  $("#status").textContent = "";
  S.chrome();
  const main = $("main");
  main.replaceChildren(...[S.stack.at(-1)()].flat(Infinity).filter((x) => x != null && x !== false));
  if (top) main.focus({ preventScroll: true });
  scrollTo(0, top ? 0 : y);
}
export function page(fn) {
  if (S.stack.length) S.stack.at(-1).position = scrollY;
  S.stack.push(fn);
  refresh(true);
}
export function back() {
  if (S.stack.length > 1) S.stack.pop();
  refresh(true);
  scrollTo(0, S.stack.at(-1).position || 0);
}
export const goBack = () => null;
export function root(fn) {
  S.stack = [];
  page(fn);
}
export async function save(prev, next, envelope) {
  return commit(prev, next, envelope).then(() => {
    if (next) S.library.set(next.master.id, next);
    else S.library.delete(prev.master.id);
  });
}
export function change(fn) {
  const id = S.id;
  const op = queue.then(async () => {
    const prev = S.library.get(id);
    if (!prev) throw Error("Viaje no disponible.");
    const next = structuredClone(prev);
    fn(next);
    if (next.trust !== prev.trust || next.master.id !== prev.master.id)
      throw Error("La identidad del viaje no puede cambiar.");
    if (JSON.stringify(next.master) !== JSON.stringify(prev.master)) await requireOwner(prev);
    if (JSON.stringify(next.keys) !== JSON.stringify(prev.keys)) await requireOwner(next);
    await save(prev, next);
  });
  queue = op.catch(() => {});
  return op;
}
export const settled = () => queue;
export async function edit(fn, draft, personal) {
  const id = S.id;
  await settled();
  const owner = S.t;
  await requireOwner(owner);
  if (S.id !== id || S.t !== owner) throw Error("Reabre la ficha y vuelve a intentar.");
  await change((t) => {
    const m = structuredClone(t.master);
    fn(m);
    m.content_version = t.master.content_version + 1;
    replace(t, m, t.pending + 1);
    personal?.(t.personal);
    if (draft) delete t.personal.drafts[draft];
  });
  tell("Cambio guardado en este dispositivo. Revisa los documentos asociados.");
}
export function form(fields, submit, fn, key) {
  const f = h("form", "", fields, h("button", { type: "submit", className: "btn primary" }, submit));
  const values = () => Object.fromEntries(new FormData(f));
  const draft = key && S.p?.drafts[key];
  if (draft) {
    for (const el of f.elements)
      if (el.name && Object.prototype.hasOwnProperty.call(draft.values, el.name))
        el.value = draft.values[el.name];
    f.prepend(
      notice("Borrador recuperado. Revisa los campos antes de guardar."),
      btn("Descartar borrador", async () => {
        await change((t) => delete t.personal.drafts[key]);
        refresh();
      }),
    );
  }
  const version = draft?.version ?? S.m?.content_version;
  if (key)
    f.oninput = run(() => {
      const data = values();
      return change((t) => {
        t.personal.drafts[key] = { version, values: data };
      });
    });
  f.onsubmit = run(async (e) => {
    e.preventDefault();
    const b = f.querySelector("[type=submit]");
    if (b.disabled) return;
    b.disabled = true;
    try {
      if (
        key &&
        version !== S.m.content_version &&
        !(await ask(
          "El viaje ha cambiado",
          "¿Aplicar este borrador sobre la versión actual?",
          "Aceptar",
          true,
          true,
        ))
      )
        return;
      await fn(values(), key);
    } finally {
      b.disabled = false;
    }
  });
  return f;
}
export function canShareFile(file) {
  try {
    return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}
export function download(name, data, type = "application/json", confirmSaved, admin = false) {
  const file = new File([data], name, { type: data.type || type });
  const a = h(
    "a",
    { download: name, href: URL.createObjectURL(file), className: "btn" },
    "Descargar de nuevo",
  );
  const status = notice(
    "Archivo preparado · " +
      name +
      ". Comprueba Descargas. Si el navegador bloquea la descarga, abre la aplicación en una pestaña independiente o usa otra opción permitida.",
  );
  const panel = card(
    status,
    controls(
      a,
      window.showSaveFilePicker &&
        btn("Guardar como…", async () => {
          try {
            const handle = await showSaveFilePicker({ suggestedName: name });
            const out = await handle.createWritable();
            await out.write(file);
            await out.close();
            status.textContent = "Archivo guardado.";
          } catch {
            status.textContent = "No se guardó el archivo. Revisa los permisos o vuelve a intentarlo.";
          }
        }),

      canShareFile(file) &&
        btn("Compartir archivo", async () => {
          try {
            await navigator.share({ files: [file] });
          } catch {
            status.textContent = "Envío cancelado o bloqueado. Puedes descargar el archivo.";
          }
        }),
      confirmSaved && btn("He guardado el archivo", confirmSaved),
      btn("Cerrar aviso", () => panel.remove()),
    ),
  );
  const main = $("main");
  if (admin) panel.classList.add("admin-group");
  main.prepend(panel);
  const observer = new MutationObserver(() => {
    if (!panel.isConnected) {
      URL.revokeObjectURL(a.href);
      observer.disconnect();
    }
  });
  observer.observe(main, { childList: true });
  a.click();
  panel.scrollIntoView();
}

export const shortDate = (date) =>
  new Date(date + "T12:00").toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function strip(list, value, onPick) {
  const el = h(
    "div",
    "date-strip",
    list.map((date) =>
      btn(
        [h("b", "", Number(date.slice(-2))), shortDate(date).split(" ")[1]],
        () => onPick(date),
        "day" + (date === value ? " active" : ""),
        { ariaLabel: shortDate(date) },
      ),
    ),
  );
  requestAnimationFrame(() => {
    const active = el.querySelector(".active");
    if (active)
      el.scrollLeft = active.offsetLeft - el.offsetLeft - el.clientWidth / 2 + active.offsetWidth / 2;
  });
  return el;
}
