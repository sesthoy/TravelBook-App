import { configured, profile, resetProfile, chooseAdmin, chooseTraveler } from "./identity.js";
import { settled, back, row } from "./ui.js";

import {
  $,
  S,
  h,
  head,
  btn,
  goBack,
  page,
  root,
  card,
  controls,
  refresh,
  save,
  select,
  icon,
  tiny,
  muted,
  title,
  ask,
  tell,
  run,
  fail,
  download,
} from "./ui.js";
import { openDB } from "./db.js";
import { dates, template, schema, guidance } from "./model.js";
import { home, itinerary, directory } from "./guide.js";
import { drafts, createTrip, historyView } from "./editor.js";
import { prepareUpdate, receive, backup, restore, exportMaster } from "./transfer.js";
import { travelTypes, problem } from "./incoming.js";
const revision = "TravelBook V1.0.5.1 · 7a3ca66d1742";
const tabs = [
  ["Inicio", "home", home],
  ["Días", "calendar", itinerary],
  ["Explorar", "compass", directory],
];
const get = (k) => {
  try {
    return localStorage.getItem((location.pathname.startsWith("/alta/") ? "tb-owner-" : "tb-") + k);
  } catch {
    return null;
  }
};
const set = (k, v) => {
  try {
    localStorage.setItem((location.pathname.startsWith("/alta/") ? "tb-owner-" : "tb-") + k, v);
  } catch {}
};
let theme = get("theme") || "Automático",
  offline = false,
  installEvent,
  registration;
const dark = matchMedia("(prefers-color-scheme:dark)");
function paint() {
  document.documentElement.classList.toggle(
    "dark",
    theme === "Oscuro" || (theme === "Automático" && dark.matches),
  );
  document.querySelector('meta[name="theme-color"]').content =
    document.documentElement.classList.contains("dark") ? "#101418" : "#283F59";
}
dark.onchange = paint;
paint();
function connection() {
  const label =
    (navigator.onLine ? "Con red" : "Sin red") +
    " · " +
    (offline ? "Programa disponible sin conexión" : "Sin verificar disponibilidad offline");
  if ($("#offline")) $("#offline").textContent = label;
  return label;
}
window.ononline = window.onoffline = () => {
  connection();
  if (
    S.t &&
    document.querySelector("#weather-network,#network-note") &&
    !document.querySelector("dialog").open
  )
    refresh();
};
function pick(zip = false, own = false) {
  const el = $("#receive");
  // En iOS, Archivos puede deshabilitar documentos sin tipo registrado al filtrar.
  if (zip) el.accept = ".zip,application/zip";
  else if (/Android/i.test(navigator.userAgent)) el.accept = travelTypes;
  else el.removeAttribute("accept");
  el.value = "";
  el.onchange = run(() => el.files.length && (zip ? restore(el.files[0]) : receive(el.files[0], own)));
  el.click();
}
const instructions = /iPhone|iPad/.test(navigator.userAgent)
  ? "En WhatsApp pulsa Compartir y Guardar en Archivos. Abre TravelBook desde su icono y selecciona el viaje."
  : "Descarga el adjunto sin abrirlo. Pulsa Recibir mi viaje y búscalo en Descargas o Documentos. Si aparece Compartir → TravelBook, también puedes usarlo.";
function empty() {
  return [
    h(
      "div",
      "stack splash",
      h("div", "app-icon", icon("book")),
      head("TravelBook", "Tu próximo viaje empieza aquí."),
    ),
    btn([icon("folder"), "Recibir mi viaje"], () => pick(), "btn primary"),
    muted(instructions),
    h(
      "small",
      "center",
      "iPhone · Safari → Compartir → Añadir a inicio. Android · Chrome → Instalar aplicación.",
    ),
    S.admin &&
      h(
        "section",
        "panel stack admin-group",
        title("ADMIN"),
        btn("Crear viaje", () => page(createTrip)),
        btn("Importar maestro", () => pick(false, true)),
      ),
    btn("Restaurar copia privada (.zip)", () => pick(true)),
    tiny(revision),
    resetButton(),
  ];
}
const incoming = [];
async function openFile(file) {
  if (!profile()) {
    incoming.push(file);
    return;
  }
  if ($("dialog").open) {
    $("dialog").addEventListener(
      "close",
      run(() => openFile(file)),
      { once: true },
    );
    return;
  }
  await receive(file);
}
async function ready() {
  activate(S.library.has(get("active")) ? get("active") : S.library.keys().next().value);
  while (incoming.length && profile()) await receive(incoming.shift());
}
function setup() {
  return [
    h(
      "div",
      "stack splash",
      h("div", "app-icon", icon("book")),
      head("TravelBook", "Elige tu perfil en este dispositivo."),
    ),
    btn(
      "Soy ADMIN",
      async () => {
        if (!configured) {
          await ask(
            "Configuración pendiente",
            "Esta copia todavía no tiene un PIN de ADMIN. Utiliza la compilación preparada por el propietario.",
            "Entendido",
            false,
          );
          return;
        }
        const pin = h("input", {
          type: "password",
          inputMode: "numeric",
          maxLength: 4,
          autocomplete: "off",
          autofocus: true,
        });
        if (
          !(await ask(
            "Soy ADMIN",
            h("label", "", "PIN de cuatro cifras", pin),
            "Continuar",
            true,
            true,
          ))
        )
          return;
        const value = pin.value;
        pin.value = "";
        await chooseAdmin(value);
        await ready();
      },
      "btn admin-only",
    ),
    btn(
      "Soy VIAJERO",
      async () => {
        chooseTraveler();
        await ready();
      },
      "primary",
    ),
  ];
}
function resetButton() {
  return btn("Restablecer perfil", async () => {
    if (
      !(await ask(
        "Restablecer perfil",
        "Volverás a elegir tu perfil en este dispositivo. Tus viajes, documentos y recuerdos se conservarán.",
        "Restablecer",
      ))
    )
      return;
    await settled();
    resetProfile();
    location.reload();
  });
}
window.addEventListener("storage", (e) => {
  if (e.key === "tb-profile" || e.key === null) location.reload();
});
function manage() {
  return [
    goBack(),
    head("Mis viajes", "Copias de este dispositivo"),
    h(
      "label",
      "",
      "Viaje",
      select(
        "trip",
        [...S.library].map(([id, t]) => [id, t.master.title]),
        S.id,
        activate,
      ),
    ),
    [S.t].map((t) =>
      card(
        title(t.master.title),
        muted(t.master.start_date + " — " + t.master.end_date),
        controls(
          btn("Copia previa", () => backup(t)),
          btn(
            "Eliminar",
            async () => {
              if (
                !(await ask(
                  "Eliminar " + t.master.title,
                  "Se borrarán el viaje, historial, documentos internos, borradores y recuerdos. Los originales externos se conservan. Cancela para hacer una copia previa.",
                  "Eliminar de este dispositivo",
                ))
              )
                return;
              await save(t, null);
              if (S.id === t.master.id) activate(S.library.keys().next().value);
              else refresh();
            },
            "danger",
          ),
        ),
      ),
    ),
  ];
}
function settings() {
  const t = S.t;
  const line = (i, n, fn, sub) =>
    btn([icon(i), h("div", "grow", h("b", "", n), sub && tiny(sub)), icon("arrow")], fn, "navrow", {
      ariaLabel: n,
    });
  return [
    head("Ajustes", S.admin ? "ADMIN" : "VIAJERO"),
    h(
      "section",
      "panel",
      line("folder", "Recibir viaje o cambios", () => pick()),
      line("bag", "Mis viajes", () => page(manage)),
      line(
        "cloud",
        "Preparar sin conexión",
        () => prepare(true),
        offline ? "Programa disponible sin conexión" : "Consulta el viaje sin cobertura",
      ),
      line("moon", "Apariencia", async () => {
        const el = select("theme", ["Automático", "Claro", "Oscuro"], theme);
        if (await ask("Apariencia", h("label", "", "Tema", el))) {
          theme = el.value;
          set("theme", theme);
          paint();
        }
      }),
      line("down", "Guardar mis datos", () => backup(S.t)),
      line("up", "Restaurar copia privada (.zip)", () => pick(true)),
      line("refresh", "Actualizar TravelBook", update),
    ),
    S.admin &&
      h(
        "section",
        "panel admin-group",
        h("h2", "", "ADMIN"),
        line("plus", "Importar maestro", () => pick(false, true)),
        line("calendar", "Crear viaje", () => page(createTrip)),
        line("plane", "Enviar viaje", () => prepareUpdate(true)),
        line("refresh", "Enviar cambios", () => prepareUpdate()),
        line(
          "book",
          t.pending ? "Cambios pendientes" : "Sin cambios pendientes",
          () => page(historyView),
          "Historial · V" + S.m.content_version,
        ),
        h(
          "details",
          "",
          h("summary", "", "Herramientas avanzadas"),
          line("folder", "Exportar documento maestro", () => exportMaster(S.m)),
          Object.keys(S.p.drafts).length > 0 && line("folder", "Borradores", () => page(drafts)),
          title("TravelBook Master e IA"),
          controls(
            btn("Plantilla TBM", () =>
              download("Plantilla.json", JSON.stringify(template()), "application/json", null, true),
            ),
            btn("Esquema", () =>
              download("Esquema.json", JSON.stringify(schema()), "application/json", null, true),
            ),
            btn("Instrucciones IA", () =>
              download(
                "TravelBook_Master_Generador_IA_V1.3.md",
                guidance(),
                "text/markdown",
                null,
                true,
              ),
            ),
          ),
        ),
      ),
    installEvent &&
      btn("Instalar TravelBook", async () => {
        await installEvent.prompt();
        installEvent = null;
        refresh();
      }),
    resetButton(),
    row(tiny(revision), h("small", { id: "offline" }, connection())),
  ];
}
function activate(id) {
  S.id = id;
  S.filters = {};
  S.viewPlans = {};
  S.blogDay = null;
  S.favorites = false;
  set("active", id || "");
  const date = S.m && new Date().toLocaleDateString("sv-SE", { timeZone: S.m.timezone });
  S.day = S.m ? (dates(S.m).includes(date) ? date : dates(S.m)[0]) : null;
  S.nav(0);
}
Object.assign(S, {
  activate,
  backup: () => backup(S.t),
  prepare: () => prepare(true),
  settings: () => page(settings),
  exportMaster,
  offline: connection,
  nav: (i) => {
    S.tab = i;
    root(S.t ? tabs[i][2] : empty);
  },
  chrome: () => {
    const m = S.m;
    const deep = S.stack.length > 1;
    $("header").replaceChildren(
      deep || S.tab
        ? btn(icon("left"), deep ? back : () => S.nav(0), "icon-btn", { ariaLabel: "Volver" })
        : h("span", "brand", "TravelBook"),
    );
    if (m && S.stack.at(-1) !== settings)
      $("header").append(btn(icon("settings"), S.settings, "icon-btn", { ariaLabel: "Ajustes" }));
    $("nav").hidden = !m;
    $("nav").replaceChildren(
      ...(m
        ? tabs.map(([name, i], j) =>
            btn([icon(i), name], () => S.nav(j), S.tab === j ? "active" : "nav-item", {
              ariaCurrent: S.tab === j ? "page" : null,
            }),
          )
        : []),
    );
  },
});
async function prepare(manual = false) {
  if (!navigator.serviceWorker) throw Error("Necesitas HTTPS o localhost y un navegador compatible.");
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
  ]);
  if (!reg?.active)
    throw Error("Todavía no hay una versión offline. Vuelve a abrir la aplicación con conexión.");
  const channel = new MessageChannel();
  offline = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 15000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data);
    };
    reg.active.postMessage("check", [channel.port2]);
  });
  connection();
  if (manual) {
    const persistent = await navigator.storage?.persist?.().catch(() => false);
    await ask(
      "Almacenamiento",
      [
        connection(),
        S.t &&
          muted(
            S.m.start_date +
              " — " +
              S.m.end_date +
              " · " +
              S.m.places.length +
              " lugares · " +
              S.t.docs.length +
              " documentos · " +
              (S.t.journal?.days.length || 0) +
              " entradas del blog en este dispositivo.",
          ),
        muted("Las calles, las rutas externas, Wikipedia y el tiempo requieren conexión."),
        muted(
          persistent
            ? "Persistencia concedida. Conserva una copia."
            : "Persistencia no garantizada. Guarda una copia privada.",
        ),
      ],
      "Entendido",
      false,
    );
  }
}
async function update() {
  if (!registration) throw Error("No hay instalación activa. Reabre con conexión.");
  try {
    await registration.update();
  } catch {
    tell("No se pudo consultar la actualización. Conservas la versión instalada.");
    return;
  }
  if (registration.installing) {
    const worker = registration.installing;
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        worker.removeEventListener("statechange", checkState);
        resolve();
      };
      const checkState = () => {
        if (worker.state !== "installing") done();
      };
      const timer = setTimeout(done, 15000);
      worker.addEventListener("statechange", checkState);
      checkState();
    });
    if (worker.state === "redundant") {
      tell("Actualización incompleta. Conservas la versión instalada.");
      return;
    }
  }
  if (registration.waiting) {
    if (
      await ask(
        "Nueva versión disponible",
        "Para actualizar, cierra las ventanas de TravelBook y vuelve a abrir.",
        "Actualizar",
        "Ahora no",
      )
    )
      tell("Cierra TravelBook y vuelve a abrir.");
    return;
  }
  tell(
    registration.installing || registration.waiting
      ? "Cierra todas las ventanas al terminar la descarga y vuelve a abrir."
      : "Consulta finalizada. No hay una versión lista para instalar.",
  );
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
async function start() {
  S.library = await openDB();
  if (profile()) await ready();
  else root(setup);
  window.launchQueue?.setConsumer?.(
    run(async (params) => {
      for (const handle of params.files || []) {
        let file;
        try {
          file = await handle.getFile();
        } catch {
          problem("access");
        }
        await openFile(file);
      }
    }),
  );
  if (!navigator.serviceWorker) return;
  navigator.serviceWorker.onmessage = run((e) =>
    e.data?.file ? openFile(e.data.file) : problem(e.data?.error === "large" ? "large" : "share"),
  );
  if (location.search === "?receive") {
    history.replaceState(null, "", "./");
    if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage("receive");
    else tell("Guarda el adjunto y selecciónalo desde TravelBook.");
  }
  try {
    registration = await navigator.serviceWorker.getRegistration("./");
    if (registration?.scope !== new URL("./", location.href).href) registration = null;
    if (!registration || !navigator.serviceWorker.controller)
      registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    await prepare();
  } catch {
    tell("No se pudo verificar el programa sin conexión.");
  }
}
start().catch((e) => {
  $("main").textContent = "No se pudo abrir la biblioteca. Revisa el almacenamiento y recarga.";
  fail(e);
});
