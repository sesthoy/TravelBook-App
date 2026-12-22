import { blog } from "./journal.js";
import {
  S,
  strip,
  shortDate,
  field,
  form,
  ask,
  back,
  tell,
  h,
  head,
  btn,
  adminBtn,
  goBack,
  page,
  card,
  edit,
  grid,
  notice,
  controls,
  refresh,
  change,
  select,
  toggle,
  icon,
  row,
  tiny,
  muted,
  title,
  link,
  mapURL,
  today,
  dayLabel,
} from "./ui.js";
import { check, safeKey, selected, dates } from "./model.js";
import { editPage, status } from "./editor.js";
import { image, sectionRef, attached, docs } from "./personal.js";
import { contextMap, discover, locationOnce, distance, visual } from "./wiki.js";
import { localMap } from "./map.js";
const at = (id) => S.m.places.find((p) => p.id === id);
function duration(a) {
  const parts = a.time.split(/[-–—]/).map((s) => s.trim().split(":").map(Number));
  if (parts.length < 2) return "";
  const [[h, m], [end, minute]] = parts;
  const minutes = ((end - h) * 60 + minute - m + 1440) % 1440;
  return minutes ? minutes + " min" : "";
}
const visitList = () => S.m.days.flatMap((d) => d.activities.map((a) => ({ a, d })));
const fold = (x) =>
  x
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const cityKey = (x) =>
  fold(x)
    .replace(/\bmilano\b/g, "milan")
    .replace(/\brome\b/g, "roma");
function cityOf(p) {
  if (p.city) return p.city;
  const m = S.m,
    cities = [...new Set(m.days.map((d) => d.city))].sort((a, b) => b.length - a.length);
  return (
    cities.find((c) =>
      (" " + cityKey(p.address).replace(/[^\p{L}\p{N}]+/gu, " ") + " ").includes(
        " " + cityKey(c) + " ",
      ),
    ) ||
    m.days.find((d) => d.activities.some((a) => a.place === p.id))?.city ||
    m.days.find((d) => p.day.includes(d.date))?.city ||
    m.city
  );
}
export const groups = [
  "Todos",
  "Qué visitar",
  "Museos y cultura",
  "Comer",
  "Tomar algo",
  "Parques y naturaleza",
  "Compras",
  "Transporte",
];
export function classify(p) {
  const c = fold(p.category),
    n = fold(p.name);
  if (
    /transporte|aeropuerto|estacion|metro|ferrocarril/.test(c) ||
    /^(aeropuerto|estacion|stazione|aeroporto) /.test(n)
  )
    return [7];
  if (/alojamiento|hotel|^base/.test(c) || /^hotel /.test(n)) return [];
  const drink = /caf[eé]|\bbar\b|cerve|copas|coctel|aperitiv|chocola|gelat|helad|pub/.test(c);
  const eat = p.food || /gastron|restaur|comer|pizza|bocadillo|cocina|panader/.test(c);
  if (drink || eat)
    return [
      ...(eat && (!drink || /restaur|comer|pizza|panader|gastron/.test(c)) ? [3] : []),
      ...(drink ? [4] : []),
    ];
  if (/compra|tienda|shopping|mercado/.test(c)) return [6];
  if (/parque|jardin|natural|naturaleza|bosque|lago/.test(c)) return [5];
  if (/muse|cultura|arte|teatro|galeria/.test(c) || /^(museo|teatro|pinacoteca) /.test(n)) return [2];
  return [1];
}
const categoryIcon = (p) =>
  ["pin", "pin", "museum", "food", "coffee", "pin", "bag", "train"][classify(p)[0] || 0];
const alpha = (a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base", numeric: true });
const dest = (p) =>
  p.coords?.join(",") || [p.name, p.address, cityOf(p), p.country].filter(Boolean).join(", ");
const directions = (p) =>
  mapURL(dest(p), true) + (p.place_id ? "&destination_place_id=" + encodeURIComponent(p.place_id) : "");
const when = () =>
  selected(S.m, { plans: S.viewPlans || {} }, S.day) || selected(S.m, { plans: {} }, dates(S.m)[0]);
function forecast() {
  const names = [
    ...new Set([
      S.m.city,
      ...S.m.days.map((d) => d.city),
      ...S.m.places.map((p) => p.city).filter(Boolean),
    ]),
  ].filter((v, i, a) => a.findIndex((x) => cityKey(x) === cityKey(v)) === i);
  const url = (city) => "https://www.google.com/search?q=" + encodeURIComponent("tiempo " + city);
  const query = link("Consultar previsión", url(names[0]), "primary");
  const picker = select("destination", names, names[0], (value) => (query.href = url(value)));
  const result = h("div", { ariaLive: "polite" });
  return [
    head("El tiempo", names.length === 1 ? names[0] : "Previsión por destino"),
    h("span", { id: "weather-network", hidden: true }),
    names.length > 1 && h("label", "", "Destino", picker),
    navigator.onLine
      ? [
          query,
          btn("El tiempo donde estoy", async () => {
            let pos;
            try {
              pos = await locationOnce();
            } catch {
              result.replaceChildren(muted("Ubicación no disponible. Elige un destino."));
              return;
            }
            const href = url(pos.map((v) => v.toFixed(2)).join(","));
            result.replaceChildren(link("Abrir previsión local", href));
            window.open(href, "_blank", "noopener,noreferrer");
          }),
          result,
        ]
      : notice("Sin conexión. Consulta la previsión al recuperar la red."),
  ];
}
const openSection = (k) => page(() => section(k));
const documentButton = (id, cat = "Otros") => btn("Mis documentos", () => page(() => docs(id, cat)));
function menu(label, ...actions) {
  if (!S.admin) return null;
  const panel = h("div", { className: "admin-actions", hidden: true }, actions);
  const plus = btn(
    "+",
    () => {
      panel.hidden = !panel.hidden;
      plus.textContent = panel.hidden ? "+" : "−";
      plus.ariaExpanded = String(!panel.hidden);
    },
    "icon-btn admin-plus",
    { ariaLabel: label, ariaExpanded: "false" },
  );
  return [plus, panel];
}
function planPlace(p, d = when()) {
  editPage("activities", null, "", { place: p.id, target: d.id, name: p.name });
}
function reference(m, id) {
  return [...m.places, ...m.days.flatMap((x) => x.activities)].find((x) => x.id === id);
}
function placeRow(p, extra = "", linked = false) {
  return btn(
    [
      icon(classify(p).some((x) => x === 3 || x === 4) ? "food" : categoryIcon(p)),
      h(
        "div",
        "grow",
        h("b", "", p.name),
        tiny(
          [extra || p.category + " · " + cityOf(p), linked ? "Recomendado" : ""]
            .filter(Boolean)
            .join(" · "),
        ),
      ),
      icon("arrow"),
    ],
    () => openPlace(p.id),
    "navrow",
    { ariaLabel: "Ver " + p.name },
  );
}
function accessCard(p) {
  const x = p.access || {};
  const line = (name, value, cls = "") =>
    h("div", "access-data", h("span", "", name), h("span", cls, value));
  return h(
    "section",
    "panel access",
    row(icon("ticket"), h("h2", "", "Información de acceso")),
    line(
      "Entrada",
      { free: "Gratis", paid: "De pago" }[x.entry] || "Por confirmar",
      "pill " + (x.entry === "free" ? "ok" : "warn"),
    ),
    line(
      "Reserva anticipada",
      { required: "Obligatoria", recommended: "Recomendada", none: "No necesaria" }[x.booking] ||
        "Por confirmar",
    ),
    x.price &&
      line(
        x.option || "Por persona",
        x.price + " " + (x.currency || S.m.currency) + (x.option ? " / persona" : ""),
      ),
    !x.price && x.option && muted(x.option),
    x.conditions && muted(x.conditions),
    x.verified && tiny("Comprobado · " + x.verified),
    x.url && link("Web oficial de entradas ↗", x.url),
  );
}
export function phase(m, date) {
  return date < m.start_date ? "Preparación" : date > m.end_date ? "De vuelta" : "Viaje";
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function home() {
  const m = S.m,
    now = today(),
    stage = phase(m, now),
    d = selected(m, { plans: {} }, now);
  const first = selected(m, { plans: {} }, m.start_date);
  const show = () => {
    S.day = d?.date || first?.date || dates(m)[0];
    delete S.viewPlans[S.day];
    S.nav(1);
  };
  const remain = daysBetween(now, m.start_date);
  const phaseText =
    stage === "Viaje"
      ? "Hoy · " + (d?.city || m.city)
      : stage === "De vuelta"
        ? "Revive tu viaje"
        : remain === 1
          ? "Falta 1 día"
          : "Faltan " + remain + " días";
  const tile = (i, n, sub, fn) =>
    btn([icon(i), h("strong", "", n), tiny(sub)], fn, "tile", { ariaLabel: n });
  const art = S.t.art[m.cover];
  return [
    h(
      "div",
      "managed",
      head(m.title, shortDate(m.start_date) + " — " + shortDate(m.end_date)),
      menu(
        "Editar viaje",
        btn("Editar viaje y portada", () => editPage("trip")),
      ),
    ),
    muted(stage + " · " + phaseText),
    art
      ? [image(art.blob, "Portada"), tiny(art.author + " · " + art.license)]
      : h("img", { className: "hero", src: "coast.webp", alt: "" }),
    grid(
      tile("calendar", "Días", d ? "Hoy · " + d.title : "Nuestro itinerario", show),
      tile("pin", "Spots", "Lugares y favoritos", () => page(spots)),
      tile("plane", "Vuelos", "Ida y vuelta", () => openSection("Vuelos")),
      tile("home", "Alojamiento", m.accommodation.name, () => openSection("Alojamiento")),
      tile("folder", "Documentos", "Billetes y entradas", () => page(() => docs())),
      tile("cloud", "El tiempo", m.city, () => openSection("Tiempo")),
    ),
    btn(
      [
        icon("book"),
        h(
          "div",
          "grow",
          h("b", "", "Mi blog de viaje"),
          tiny(
            stage === "De vuelta" ? "Crea tu cuaderno de viaje" : "Escribe y conserva tus recuerdos",
          ),
        ),
        icon("arrow"),
      ],
      () => page(blog),
      "blog-tile row",
      { ariaLabel: "Mi blog de viaje" },
    ),
    h(
      "small",
      { id: "network-note" },
      navigator.onLine
        ? ""
        : "Sin conexión · Plano local disponible. Calles, Wikipedia y el tiempo requieren red.",
    ),
  ];
}
function activityMenu(d, a, i) {
  const move = (delta) => async () => {
    await edit((m) => {
      const rows = m.days.find((x) => x.id === d.id).activities;
      rows.splice(i + delta, 0, rows.splice(i, 1)[0]);
    });
    refresh();
  };
  return menu(
    "Gestionar " + a.name,
    btn("Editar actividad", () => editPage("activities", a, "", { target: d.id })),
    i > 0 && btn("Subir", move(-1)),
    i < d.activities.length - 1 && btn("Bajar", move(1)),
    btn(a.status === "cancelled" ? "Reactivar" : "Cancelar visita", async () => {
      if (
        a.status !== "cancelled" &&
        !(await ask("Cancelar actividad", a.name, "Confirmar", true, true))
      )
        return;
      await edit(
        (m) => (reference(m, a.id).status = a.status === "cancelled" ? "pending" : "cancelled"),
      );
      refresh();
    }),
    btn(
      "Eliminar actividad",
      async () => {
        if (
          await ask(
            "Eliminar actividad",
            "Se retira del itinerario. Se conservan recuerdos y documentos.",
            "Eliminar",
          )
        ) {
          await edit((m) => {
            m.days.find((x) => x.id === d.id).activities.splice(i, 1);
            for (const item of m.sections.Entradas || [])
              if (item.activity === a.id) delete item.activity;
          });
          S.day = d.date;
          S.nav(1);
        }
      },
      "danger",
    ),
  );
}
function route(d) {
  const rows = d.activities
    .filter((a) => a.status !== "cancelled")
    .map((a) => {
      const p = at(a.place);
      return {
        name: a.name,
        coords: p?.coords,
        query: p ? dest(p) : a.name + " " + d.city,
        mode: a.travel_mode,
      };
    });
  return rows.length > 0 && btn("Mapa del día", () => page(() => localMap(rows, d)));
}
export function itinerary() {
  const m = S.m,
    d = when(),
    variants = m.days.filter((x) => x.date === d.date);
  const common =
    m.selected_plans[d.date] || variants.find((x) => x.plan === "A")?.plan || variants[0].plan;
  return [
    head("Días", m.title),
    strip(dates(m), d.date, (dt) => {
      S.day = dt;
      refresh(true);
    }),
    h(
      "div",
      "managed",
      h("div", "", h("h2", "", dayLabel(d.date)), muted(d.title), d.subtitle && tiny(d.subtitle)),
      menu(
        "Gestionar jornada",
        btn("Editar jornada", () => editPage("days", d)),
        btn("Crear plan alternativo", () => editPage("days", null, "", { date: d.date, city: d.city })),
        variants.length > 1 &&
          btn(
            "Eliminar plan",
            async () => {
              if (
                await ask(
                  "Eliminar plan",
                  d.title + " · Se conservan tus datos personales.",
                  "Eliminar",
                )
              ) {
                await edit(
                  (m) => {
                    for (const item of m.sections.Entradas || [])
                      if (d.activities.some((a) => a.id === item.activity)) delete item.activity;
                    m.days = m.days.filter((day) => day.id !== d.id);
                    if (m.selected_plans[d.date] === d.plan) delete m.selected_plans[d.date];
                  },
                  null,
                  (p) => delete p.plans[d.date],
                );
                refresh();
              }
            },
            "danger",
          ),
      ),
    ),
    variants.length > 1 && [
      h(
        "label",
        "",
        "Consultar plan",
        select(
          "planView",
          variants.map((v) => [v.plan, v.plan + " · " + v.title]),
          d.plan,
          (plan) => {
            S.viewPlans[d.date] = plan;
            refresh();
          },
        ),
      ),
      tiny("Plan del grupo · " + common),
      S.admin &&
        d.plan !== common &&
        adminBtn("Activar plan " + d.plan + " para el grupo", async () => {
          await edit(
            (m) => (m.selected_plans[d.date] = d.plan),
            null,
            (p) => delete p.plans[d.date],
          );
          delete S.viewPlans[d.date];
          refresh();
        }),
    ],
    adminBtn([icon("plus"), "Añadir actividad"], () =>
      editPage("activities", null, "", { target: d.id }),
    ),
    !d.activities.length && muted("Sin actividades para esta jornada."),
    d.activities.map((a, i) =>
      h(
        "section",
        { className: "panel activity", id: "visit-" + a.id },
        h("span", "time", a.time.split(/[-–—]/)[0]),
        btn(
          [
            h("h3", "", a.name),
            tiny(
              [
                a.status === "cancelled" ? "Cancelada" : a.status === "optional" ? "Opcional" : "",
                S.p.visited.includes(a.id)
                  ? "Realizada"
                  : S.p.skipped.includes(a.id)
                    ? "No realizada"
                    : "",
                a.description ||
                  (at(a.place)?.name !== a.name ? at(a.place)?.name : at(a.place)?.category),
                duration(a),
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          ],
          () => openVisit(a.id),
          "actlink",
          { ariaLabel: a.name },
        ),
        S.admin ? activityMenu(d, a, i) : icon("arrow"),
      ),
    ),
    route(d),
    moreInfo(),
  ];
}
function moreInfo() {
  const keys = [
    ...new Set([
      "Transporte",
      "Entradas",
      "Preparativos",
      "Presupuesto",
      "Información útil",
      ...Object.keys(S.m.sections),
    ]),
  ].filter(
    (k) =>
      !["Tiempo", "Otros alojamientos"].includes(k) &&
      (S.admin || S.m.sections[k]?.length || (k === "Preparativos" && S.m.preparations.length)),
  );
  return (
    keys.length > 0 &&
    h(
      "details",
      "panel",
      h("summary", "", "Información del viaje"),
      keys.map((k) => btn(k, () => openSection(k), "navrow")),
      S.admin &&
        h(
          "div",
          "admin-group",
          form(
            [field("Nueva sección", "section", "", "text", { required: true })],
            "Añadir sección",
            ({ section }) => {
              const key = section.trim();
              check(key && safeKey(key) && !keys.includes(key), "Usa un nombre nuevo.");
              editPage("sections", null, key);
            },
          ),
        ),
    )
  );
}
function spots() {
  const fav = S.favorites,
    places = S.m.places
      .filter((p) => (fav ? S.p.favs.includes(p.id) : classify(p).some((i) => [1, 2, 5].includes(i))))
      .sort(alpha);
  const cities = [...new Set(places.map(cityOf))].sort((a, b) => a.localeCompare(b, "es"));
  return [
    head("Spots", "Lugares que queremos visitar"),
    h(
      "div",
      "tabs",
      ["Lugares", "Mis favoritos"].map((n, i) =>
        btn(
          n,
          () => {
            S.favorites = !!i;
            refresh();
          },
          fav === !!i ? "active" : "tab",
        ),
      ),
    ),
    S.admin && !fav && adminBtn("Añadir lugar", () => editPage("places")),
    !places.length &&
      muted(
        fav ? "Pulsa el corazón de una ficha para guardarla aquí." : "No hay visitas en el catálogo.",
      ),
    cities.map((c) => [
      h("h2", "", c),
      h(
        "div",
        "spot-grid",
        places
          .filter((p) => cityOf(p) === c)
          .map((p) => btn([icon(categoryIcon(p)), h("b", "", p.name)], () => openPlace(p.id), "spot")),
      ),
    ]),
  ];
}
function openPlace(id) {
  page(() => detail(id, false));
}
function openVisit(id) {
  page(() => detail(id, true));
}
async function mark(a, d, kind) {
  await change((t) => {
    const p = t.personal,
      active = p[kind].includes(a.id);
    for (const k of ["visited", "skipped"]) p[k] = p[k].filter((id) => id !== a.id);
    delete p.log[a.id];
    if (!active) {
      p[kind].push(a.id);
      if (kind === "visited")
        p.log[a.id] = {
          name: a.name,
          date: d.date,
          time: a.time,
          title: d.title,
          note: at(a.place)?.note || "",
        };
    }
  });
  refresh();
}
function detail(id, activity) {
  const { a, d } = visitList().find((x) => x.a.id === id) || {};
  const p = at(activity ? a?.place : id),
    owner = a || p;
  if (!owner) return notice("La ficha ya no está disponible.");
  const name = owner.name,
    city = p ? cityOf(p) : d.city,
    destination = p ? dest(p) : name + " " + city;
  const kinds = p ? classify(p) : [],
    tour = kinds.some((i) => [1, 2, 5].includes(i));
  const fav = p && S.p.favs.includes(p.id);
  const sources = [
    p,
    ...(a
      ? [a]
      : visitList()
          .filter((x) => x.a.place === id)
          .map((x) => x.a)),
  ].filter(Boolean);
  const related = [...new Set(sources.flatMap((x) => x.recommendations || []))];
  const candidates = S.m.places.filter((x) => x.id !== p?.id && !related.includes(x.id)).sort(alpha);
  const picker = select(
    "recommend",
    candidates.map((x) => [x.id, x.name]),
  );
  const tickets = attached(
    id,
    p?.id,
    ...(!a
      ? visitList()
          .filter((x) => x.a.place === id)
          .map((x) => x.a.id)
      : []),
  );
  const entries = [];
  for (const item of S.m.sections.Entradas || []) {
    if (
      (item.activity && sources.some((x) => x.id === item.activity)) ||
      (item.place && item.place === p?.id)
    ) {
      tickets.push(...attached(item.id));
      entries.push(
        h(
          "div",
          "stack",
          h("b", "", item.name),
          item.status && tiny(status(item.status)),
          item.note && muted(item.note),
          item.url && item.url !== p?.access?.url && link("Web oficial", item.url),
        ),
      );
    }
  }
  const plan =
    d ||
    S.m.days.find(
      (x) =>
        x.activities.some((v) => v.place === id) && selected(S.m, { plans: {} }, x.date)?.id === x.id,
    ) ||
    S.m.days.find((x) => x.activities.some((v) => v.place === id)) ||
    when();
  const shown = new Set();
  const near = (group, label, kind) => {
    const rows = S.m.places
      .filter((x) => x.id !== p.id && classify(x).includes(group))
      .map((x) => ({ x, meters: distance(p.coords, x.coords), linked: related.includes(x.id) }))
      .filter((v) => v.meters <= 800)
      .sort((a, b) => a.meters - b.meters || Number(b.linked) - Number(a.linked))
      .slice(0, 5);
    rows.forEach((v) => shown.add(v.x.id));
    return h(
      "section",
      "panel",
      h("h2", "", label),
      rows.map(({ x, meters, linked }) =>
        placeRow(x, (x.cuisine || x.category) + " · " + meters + " m", linked),
      ),
      rows.length
        ? tiny("En línea recta desde la visita")
        : [
            muted("Sin opciones cercanas verificadas."),
            navigator.onLine &&
              link("Buscar " + kind + " en Maps", contextMap(kind, p, destination), "inline"),
          ],
    );
  };
  const groupsNear = tour
    ? [near(3, "Comer cerca", "restaurantes"), near(4, "Tomar algo", "cafeterías")]
    : [];
  const others = related.filter((ref) => !shown.has(ref));
  const unlink = select(
    "unlink",
    related.map((ref) => [ref, at(ref).name]),
    related[0],
  );
  return [
    row(
      h(
        "div",
        "grow",
        head(name, [p?.category, p?.address || city, p?.country].filter(Boolean).join(" · ")),
      ),
      p &&
        btn(
          icon("heart"),
          async () => {
            await change((t) => {
              t.personal.favs = fav
                ? t.personal.favs.filter((v) => v !== id && v !== p.id)
                : [...t.personal.favs, p.id];
            });
            refresh();
          },
          "icon-btn heart" + (fav ? " saved" : ""),
          { ariaLabel: fav ? "Quitar favorito" : "Guardar favorito", ariaPressed: String(fav) },
        ),
    ),
    p?.note && h("p", "", p.note),
    tour && accessCard(p),
    entries.length > 0 && card(h("h2", "", "Entradas"), entries),
    (tickets.length > 0 || tour) &&
      card(
        row(icon("doc"), h("h2", "", "Documentos asociados")),
        tickets.length ? tickets : muted("Aquí aparecerán las entradas incorporadas al viaje."),
      ),
    link("Cómo llegar", p ? directions(p) : mapURL(destination, true), "primary"),
    h(
      "div",
      tour ? "grid" : "stack",
      btn("Ver en mapa", () =>
        page(() => [
          ...localMap([{ name, coords: p?.coords, query: destination }]),
          p?.map && link("Mapa externo", p.map),
        ]),
      ),
      tour &&
        link(
          "Wiki",
          "https://es.wikipedia.org/w/index.php?search=" + encodeURIComponent(p.wiki || p.name),
        ),
    ),
    !navigator.onLine && tiny("Los enlaces externos requieren conexión."),

    a &&
      card(
        h(
          "div",
          "managed",
          h(
            "div",
            "",
            title(
              a.status === "cancelled"
                ? "Actividad cancelada"
                : a.status === "optional"
                  ? "Actividad opcional"
                  : "Actividad prevista",
            ),
            muted(shortDate(d.date) + " · " + a.time),
            a.description && h("p", "", a.description),
          ),
          S.admin && activityMenu(d, a, d.activities.indexOf(a)),
        ),
        controls(
          btn(S.p.visited.includes(id) ? "✓ Realizada" : "Marcar realizada", () =>
            mark(a, d, "visited"),
          ),
          btn((S.p.skipped.includes(id) ? "✓ " : "") + "No he realizado esta visita", () =>
            mark(a, d, "skipped"),
          ),
        ),
      ),
    p &&
      ((p.official && p.official !== p.access?.url) || S.admin) &&
      card(
        h(
          "div",
          "managed",
          title("Sobre este lugar"),
          menu(
            "Gestionar lugar",
            btn("Editar lugar", () => editPage("places", p)),
            btn("Añadir al itinerario", () => planPlace(p, plan)),
            btn(
              "Eliminar lugar",
              async () => {
                if (visitList().some((x) => x.a.place === p.id))
                  return tell("Retira primero las actividades vinculadas.");
                if (
                  await ask(
                    "Eliminar lugar",
                    "Se quitarán sus recomendaciones. Tus datos personales se conservan.",
                    "Eliminar",
                  )
                ) {
                  await edit((m) => {
                    for (const item of m.sections.Entradas || [])
                      if (item.place === p.id) delete item.place;
                    m.places = m.places.filter((x) => x.id !== p.id);
                    if (m.cover === p.id) delete m.cover;
                    for (const x of [...m.places, ...m.days.flatMap((d) => d.activities)])
                      if (x.recommendations)
                        x.recommendations = x.recommendations.filter((id) => id !== p.id);
                  });
                  back();
                }
              },
              "danger",
            ),
          ),
        ),

        p.official && p.official !== p.access?.url && link("Web oficial", p.official),
      ),
    groupsNear,
    others.length > 0 &&
      card(
        title("Recomendaciones vinculadas"),
        others.map((ref) => {
          const x = at(ref),
            meters = distance(p?.coords, x.coords);
          return placeRow(
            x,
            [
              x.cuisine || x.category,
              Number.isFinite(meters) ? meters + " m en línea recta" : "Distancia sin verificar",
            ].join(" · "),
            true,
          );
        }),
      ),
    S.admin &&
      h(
        "details",
        "panel admin-group",
        h("summary", "btn", icon("plus"), "Añadir recomendación"),
        candidates.length > 0 && [
          h("label", "", "Lugar del directorio", picker),
          adminBtn("Guardar recomendación", async () => {
            await edit((m) => {
              const x = reference(m, id);
              x.recommendations = [...new Set([...(x.recommendations || []), picker.value])];
            });
            refresh();
          }),
        ],
        adminBtn("Crear y vincular lugar", () => editPage("places", null, "", { associate: id })),
        related.length > 0 && [
          h("label", "", "Vínculos actuales", unlink),
          adminBtn(
            "Retirar recomendación",
            async () => {
              await edit((m) => {
                for (const source of sources) {
                  const x = reference(m, source.id);
                  if (x.recommendations)
                    x.recommendations = x.recommendations.filter((ref) => ref !== unlink.value);
                }
              });
              refresh();
            },
            "danger",
          ),
        ],
      ),
    tour &&
      S.admin &&
      h("details", "panel admin-group", h("summary", "", "Imagen de portada"), visual(p)),
    documentButton(id, "Entradas"),
  ];
}
export function directory() {
  let filtered = [];
  const mapButton = btn(
    "Ver en mapa",
    () => {
      const rows = filtered.map((p) => ({ name: p.name, coords: p.coords, query: dest(p) }));
      page(() => localMap(rows));
    },
    "primary",
  );
  const results = h("section", "panel"),
    filters = (S.filters.directory ??= {}),
    search = h("input", {
      type: "search",
      ariaLabel: "Buscar un lugar",
      placeholder: "Buscar un lugar",
      value: filters.q || "",
    });
  const cities = [...new Map(S.m.places.map((p) => [cityKey(cityOf(p)), cityOf(p)])).values()];
  const city = select("destination", ["Todos", ...cities], filters.city),
    cat = select("category", groups, filters.cat);
  const draw = () => {
    Object.assign(filters, { city: city.value, cat: cat.value, q: search.value });
    const rows = S.m.places
      .filter(
        (p) =>
          (!cat.selectedIndex || classify(p).includes(cat.selectedIndex)) &&
          (!city.selectedIndex || cityKey(cityOf(p)) === cityKey(city.value)) &&
          cityKey([p.name, p.address, p.note, p.category, cityOf(p), p.country].join(" ")).includes(
            cityKey(search.value),
          ),
      )
      .sort(alpha);
    filtered = rows;
    mapButton.disabled = !rows.length;
    results.replaceChildren(
      ...(rows.length
        ? rows.map((p) => placeRow(p, (groups[classify(p)[0]] || p.category) + " · " + cityOf(p)))
        : [
            muted("Sin resultados. Prueba otro destino o categoría."),
            btn("Limpiar filtros", () => {
              S.filters.directory = {};
              refresh();
            }),
          ]),
    );
  };
  city.oninput = cat.oninput = search.oninput = draw;
  draw();
  return [
    head("Explorar", "Encuentra un lugar del viaje"),
    search,
    h("div", "filters", h("label", "", "Destino", city), h("label", "", "Categoría", cat)),
    mapButton,
    S.admin && adminBtn("Añadir lugar", () => editPage("places")),
    results,
    navigator.onLine && btn("Descubrir en Wikipedia", () => page(discover)),
  ];
}
function section(k) {
  if (k === "Tiempo") return forecast();
  const m = S.m;
  const group =
    { Vuelos: "flights", Alojamiento: "accommodation", Preparativos: "preparations" }[k] || "sections";
  const items = group === "sections" ? m.sections[k] || [] : [m[group]].flat();
  return [
    goBack(),
    head(k, shortDate(m.start_date) + " — " + shortDate(m.end_date)),
    k === "Alojamiento" &&
      S.admin &&
      adminBtn("Añadir otro alojamiento", () => editPage("sections", null, "Otros alojamientos")),
    k === "Alojamiento" &&
      m.sections["Otros alojamientos"] &&
      btn("Otros alojamientos", () => openSection("Otros alojamientos")),
    k !== "Tiempo" && !items.length && muted("Sin información todavía."),
    items.map((x, i) => {
      const manage =
        S.admin &&
        menu(
          "Gestionar " + x.name,
          btn("Editar", () => editPage(group, x, k)),
          group !== "accommodation" &&
            btn(
              "Eliminar",
              async () => {
                if (
                  await ask("Eliminar ficha", "Se conservarán tus documentos y recuerdos.", "Eliminar")
                ) {
                  await edit((next) =>
                    (group === "sections" ? next.sections[k] : next[group]).splice(i, 1),
                  );
                  refresh();
                }
              },
              "danger",
            ),
        );
      return group === "preparations"
        ? card(
            h(
              "div",
              "managed",
              toggle(x.name, S.p.prep["task:" + x.name] ?? x.done, async (checked) => {
                try {
                  await change((t) => (t.personal.prep["task:" + x.name] = checked));
                } finally {
                  refresh();
                }
              }),
              manage,
            ),
          )
        : card(
            h("div", "managed", title(x.name), manage),
            x.status && h("span", "chip", status(x.status)),
            x.date && muted([x.date, x.direction, x.airport, x.time].join(" · ")),
            x.address && muted(x.address),
            h("p", "", x.note),
            (x.address || x.airport) &&
              link(
                "Cómo llegar",
                mapURL(x.airport || [x.address, m.days[0]?.city || m.city].join(", "), true),
                "primary",
              ),
            controls(
              x.url && link("Web oficial", x.url),

              documentButton(sectionRef(k, x), k),
              attached(sectionRef(k, x), k),
            ),
          );
    }),
    k === "Información útil" && btn("Emergencias", () => openSection("Emergencias")),
    S.admin && group !== "accommodation" && adminBtn("Añadir", () => editPage(group, null, k)),
  ];
}
