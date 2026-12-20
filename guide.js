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
import { contextMap, discover, nearby, distance } from "./wiki.js";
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
  const drink = /caf[eé]|bar|cerve|copas|coctel|aperitiv|chocola|gelat|helad|pub/.test(c);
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
const when = () => selected(S.m, S.p, S.day) || selected(S.m, S.p, dates(S.m)[0]);
const weather = (city) =>
  link(
    "Previsión · " + city,
    "https://www.google.com/search?q=" + encodeURIComponent("tiempo " + city),
  );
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
function association(owner, p) {
  const linked = owner.recommendations?.includes(p.id);
  return btn(
    linked ? "Retirar recomendación" : "Añadir como recomendación",
    async () => {
      await edit((m) => {
        const x = reference(m, owner.id);
        x.recommendations = linked
          ? x.recommendations.filter((id) => id !== p.id)
          : [...new Set([...(x.recommendations || []), p.id])];
      });
      refresh();
      tell(linked ? "Recomendación retirada" : "Recomendación guardada");
    },
    linked ? "danger" : "",
  );
}
function placeRow(p, extra = "", owner, d) {
  const scheduled = visitList().some(({ a }) => a.place === p.id && a.status !== "cancelled");
  const line = btn(
    [
      icon(categoryIcon(p)),
      h(
        "div",
        "grow",
        h("b", "", p.name),
        tiny(
          [
            extra || p.category + " · " + cityOf(p),
            scheduled && owner ? "En el itinerario" : "",
            owner?.recommendations?.includes(p.id) ? "Recomendado" : "",
          ]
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
  if (!owner) return line;
  return h(
    "div",
    "managed",
    line,
    menu(
      "Gestionar " + p.name,
      btn("Editar lugar", () => editPage("places", p)),
      btn("Añadir al itinerario", () => planPlace(p, d)),
      association(owner, p),
    ),
    link("Cómo llegar", directions(p), "inline"),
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
    d = selected(m, S.p, now);
  const first = selected(m, S.p, m.start_date);
  const show = () => {
    S.day = d?.date || first?.date || dates(m)[0];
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
      navigator.onLine ? "" : "Sin conexión · Mapas, Wikipedia y el tiempo requieren red.",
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
      if (a.status !== "cancelled" && !(await ask("Cancelar actividad", a.name, "Confirmar"))) return;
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
  const points = d.activities
    .filter((a) => a.status !== "cancelled" && at(a.place))
    .map((a) => dest(at(a.place)));
  const params = new URLSearchParams({
    api: "1",
    destination: points.at(-1) || d.city,
    travelmode: "walking",
  });
  if (points.length > 1) params.set("waypoints", points.slice(0, -1).join("|"));
  return link("Mapa del día", "https://www.google.com/maps/dir/?" + params);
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
        "div",
        "tabs",
        variants.map((v) =>
          btn(
            v.plan + " · " + v.title,
            async () => {
              if (S.admin)
                await edit(
                  (m) => (m.selected_plans[d.date] = v.plan),
                  null,
                  (p) => delete p.plans[d.date],
                );
              else
                await change((t) => {
                  if (v.plan === common) delete t.personal.plans[d.date];
                  else t.personal.plans[d.date] = v.plan;
                });
              refresh();
            },
            v.id === d.id ? "active" : "tab",
          ),
        ),
      ),
      tiny(S.admin ? "Plan del grupo" : "Plan del grupo · " + common + " · Tu elección · " + d.plan),
    ],
    S.admin &&
      btn(
        [icon("plus"), "Añadir actividad"],
        () => editPage("activities", null, "", { target: d.id }),
        "primary",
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
        form(
          [field("Nueva sección", "section", "", "text", { required: true })],
          "Añadir sección",
          ({ section }) => {
            const key = section.trim();
            check(key && safeKey(key) && !keys.includes(key), "Usa un nombre nuevo.");
            editPage("sections", null, key);
          },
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
    S.admin && !fav && btn("Añadir lugar", () => editPage("places"), "primary"),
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
  for (const item of S.m.sections.Entradas || []) {
    if (
      (item.activity && sources.some((x) => x.id === item.activity)) ||
      (item.place && item.place === p?.id)
    ) {
      tickets.push(
        h(
          "div",
          "stack",
          h("b", "", item.name),
          item.status && tiny(status(item.status)),
          item.note && muted(item.note),
          item.url && link("Web oficial", item.url),
          attached(item.id),
        ),
      );
    }
  }
  const plan =
    d ||
    S.m.days.find(
      (x) => x.activities.some((v) => v.place === id) && selected(S.m, S.p, x.date)?.id === x.id,
    ) ||
    S.m.days.find((x) => x.activities.some((v) => v.place === id)) ||
    when();
  const recs = (label, test, kind) => {
    const rows = candidates
      .filter(
        (x) =>
          test(classify(x)) &&
          (p?.coords && x.coords
            ? distance(p.coords, x.coords) <= 2000
            : cityKey(cityOf(x)) === cityKey(city)),
      )
      .sort((x, y) => distance(p?.coords, x.coords) - distance(p?.coords, y.coords))
      .slice(0, 4);
    if (!rows.length && !kind) return null;
    return h(
      "section",
      "panel",
      h("h2", "", label),
      !rows.length && muted("Sin sugerencias locales."),
      rows.map((x) =>
        placeRow(
          x,
          p?.coords && x.coords
            ? distance(p.coords, x.coords) + " m en línea recta"
            : cityOf(x) + " · " + x.category,
          owner,
          plan,
        ),
      ),
      kind &&
        navigator.onLine &&
        link("Buscar más en Google Maps", contextMap(kind, p, destination), "inline"),
    );
  };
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
    link("Cómo llegar", p ? directions(p) : mapURL(destination, true), "primary"),
    h(
      "div",
      tour ? "grid" : "stack",
      link("Ver en mapa", p?.map || mapURL(destination)),
      tour &&
        link(
          "Conocer el lugar",
          "https://es.wikipedia.org/w/index.php?search=" + encodeURIComponent(p.wiki || p.name),
        ),
    ),
    !navigator.onLine && tiny("Los enlaces externos requieren conexión."),
    tickets.length > 0 && card(title("Entradas y documentos"), tickets),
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
      (p.note || p.official || S.admin) &&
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
        p.note && h("p", "", p.note),
        p.official && link("Web oficial", p.official),
      ),
    related.length > 0 &&
      card(
        title("Recomendaciones"),
        related.map((ref) =>
          placeRow(
            at(ref),
            "",
            sources.find((x) => x.recommendations?.includes(ref)),
            plan,
          ),
        ),
      ),
    S.admin &&
      h(
        "details",
        "panel",
        h("summary", "", "Vincular recomendación"),
        candidates.length > 0 && [
          h("label", "", "Lugar del directorio", picker),
          btn("Guardar recomendación", async () => {
            await edit((m) => {
              const x = reference(m, id);
              x.recommendations = [...new Set([...(x.recommendations || []), picker.value])];
            });
            refresh();
          }),
        ],
        btn("Crear y vincular lugar", () => editPage("places", null, "", { associate: id })),
      ),
    tour && [
      recs("Comer cerca", (x) => x.includes(3), "restaurantes"),
      recs("Tomar algo", (x) => x.includes(4), "cafeterías"),
      recs("Otros lugares cercanos", (x) => x.some((i) => [1, 2, 5].includes(i))),
      h(
        "details",
        "panel",
        h("summary", "", "Más información en Wikipedia"),
        nearby(p, destination, (x, extra) => placeRow(x, extra, owner, plan), owner, plan),
      ),
    ],
    documentButton(id, "Entradas"),
  ];
}
export function directory(map = false) {
  const results = h("section", "panel"),
    filters = (S.filters[map] ??= {}),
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
    results.replaceChildren(
      ...(rows.length
        ? rows.map((p) => placeRow(p, (groups[classify(p)[0]] || p.category) + " · " + cityOf(p)))
        : [
            muted("Sin resultados. Prueba otro destino o categoría."),
            btn("Limpiar filtros", () => {
              S.filters[map] = {};
              refresh();
            }),
          ]),
    );
  };
  city.oninput = cat.oninput = search.oninput = draw;
  draw();
  return [
    head(
      map ? "Mapa" : "Explorar",
      map ? "Lugares guardados del viaje" : "Encuentra un lugar del viaje",
    ),
    search,
    h("div", "filters", h("label", "", "Destino", city), h("label", "", "Categoría", cat)),
    map && [
      grid(link("Ver en mapa", mapURL(city.selectedIndex ? city.value : S.m.city)), route(when())),
      !navigator.onLine && tiny("Los mapas requieren conexión."),
    ],
    S.admin && btn("Añadir lugar", () => editPage("places"), "primary"),
    results,
    !map && navigator.onLine && btn("Descubrir en Wikipedia", () => page(discover)),
  ];
}
function section(k) {
  const m = S.m;
  const group =
    { Vuelos: "flights", Alojamiento: "accommodation", Preparativos: "preparations" }[k] || "sections";
  const items = group === "sections" ? m.sections[k] || [] : [m[group]].flat();
  return [
    goBack(),
    head(
      k === "Tiempo" ? "El tiempo en " + m.city : k,
      k === "Tiempo"
        ? shortDate(today()) +
            " · " +
            (navigator.onLine ? "Consulta en línea" : "Sin red · previsión no disponible")
        : shortDate(m.start_date) + " — " + shortDate(m.end_date),
    ),
    k === "Alojamiento" &&
      S.admin &&
      btn("Añadir otro alojamiento", () => editPage("sections", null, "Otros alojamientos")),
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
    k === "Tiempo" && h("span", { hidden: true, id: "weather-network" }),
    k === "Tiempo" &&
      navigator.onLine &&
      controls([...new Set(m.days.map((d) => d.city))].map(weather)),
    k === "Información útil" && btn("Emergencias", () => openSection("Emergencias")),
    S.admin && group !== "accommodation" && btn("Añadir", () => editPage(group, null, k)),
  ];
}
