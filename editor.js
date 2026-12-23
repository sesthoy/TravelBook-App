import { createOwned } from "./identity.js";
import {
  S,
  h,
  head,
  btn,
  adminBtn,
  goBack,
  page,
  back,
  card,
  field,
  form,
  edit,
  notice,
  controls,
  ask,
  refresh,
  save,
  change,
} from "./ui.js";
import { uid, template, check, safeKey, changes } from "./model.js";
const labels = {
  name: "Nombre",
  title: "Título",
  description: "Descripción",
  cover: "Portada · foto local del lugar",
  city: "Ciudad",
  start_date: "Inicio",
  end_date: "Fin",
  timezone: "Zona horaria IANA",
  currency: "Moneda",
  travellers: "Personas",
  source: "Fuente",
  date: "Fecha",
  subtitle: "Subtítulo",
  plan: "Plan",
  time: "Hora o intervalo",
  airport: "Aeropuerto",
  direction: "Llegada / salida",
  note: "Descripción, precio y observaciones comunes",
  status: "Estado",
  address: "Dirección pública",
  url: "Enlace público",
  category: "Categoría",
  day: "Día o plan sugerido",
  map: "Mapa",
  official: "Web oficial",
  wiki: "Título en Wikipedia",
  food: "Gastronomía",
  lat: "Latitud",
  lon: "Longitud",
  done: "Completado",
  place: "Lugar",
  target: "Jornada y alternativa",
};
const fields = {
  trip: "title description cover city start_date end_date timezone currency travellers source",
  flights: "name date time airport direction status note",
  accommodation: "name address status note url",
  days: "date title subtitle city",
  activities: "target time name place status",
  places: "name category address day food note lat lon map source official wiki",
  sections: "name note status url",
  preparations: "name done",
};
export const sections = [
  "Transporte",
  "Entradas",
  "Tiempo",
  "Presupuesto",
  "Información útil",
  "Emergencias",
  "Excursiones",
];
const names = {
  trip: "Datos del viaje",
  flights: "Vuelos",
  accommodation: "Alojamiento",
  days: "Jornadas y planes",
  activities: "Actividad",
  places: "Lugares y establecimientos",
  sections: "Información y reservas",
  preparations: "Preparativos",
};
export const states = {
  pending: "Pendiente",
  new: "Nueva",
  cancelled: "Cancelada",
  done: "Realizada",
  confirmed: "Confirmada",
  estimated: "Estimación",
};
export const status = (x) => (Object.prototype.hasOwnProperty.call(states, x) ? states[x] : x);
function input(k, v, group, m) {
  let type = "text";
  if (["date", "start_date", "end_date"].includes(k)) type = "date";
  if (k === "travellers") type = "number";
  if (k === "note") type = "area";
  if (["url", "official", "map"].includes(k) || (k === "source" && group === "places")) type = "url";
  if (k === "food" || k === "done")
    type = [
      ["false", "No"],
      ["true", "Sí"],
    ];
  if (k === "status")
    type = [
      ...new Set([
        ...(group === "activities"
          ? ["pending", "new", "cancelled", "done"]
          : ["pending", "estimated", "confirmed", "cancelled", "done"]),
        ...(v ? [v] : []),
      ]),
    ].map((x) => [x, status(x)]);
  if (k === "target") type = m.days.map((d) => [d.id, d.date + " · " + d.title + " · " + d.plan]);
  if (k === "cover") type = [["", "Costa · predeterminada"], ...m.places.map((p) => [p.id, p.name])];
  if (k === "place")
    type = [["", "Sin lugar asociado"], ...m.places.map((p) => [p.id, p.name + " · " + p.address])];
  return field(labels[k], k, String(v ?? ""), type, {
    required: [
      "date",
      "start_date",
      "end_date",
      "title",
      "name",
      "city",
      "travellers",
      "category",
      "plan",
      "timezone",
      "currency",
    ].includes(k),
  });
}
function normalize(data) {
  for (const [k, v] of Object.entries(data)) data[k] = v.trim();
  for (const k of ["food", "done"]) if (k in data) data[k] = data[k] === "true";
  if ("travellers" in data) data.travellers = Number(data.travellers);
  if ("lat" in data) {
    check((data.lat === "") === (data.lon === ""), "Indica las dos coordenadas.");
    if (data.lat) data.coords = [Number(data.lat), Number(data.lon)];
    delete data.lat;
    delete data.lon;
  }
  if (!data.place) delete data.place;
}
export function createTrip() {
  check(S.admin);
  const m = template();
  return [
    goBack(),
    head("Crear viaje"),
    h(
      "section",
      "panel stack admin-group",
      form(
        fields.trip.split(" ").map((k) => input(k, m[k], "trip", m)),
        "Crear viaje",
        async (v) => {
          normalize(v);
          if (!v.cover) delete v.cover;
          Object.assign(m, v);
          m.days[0].date = m.start_date;
          m.days[0].city = m.city;
          const t = await createOwned(m);
          await save(null, t);
          S.activate(t.master.id);
        },
      ),
    ),
  ];
}
function rows(m, group, section) {
  return group === "sections" ? m.sections[section] || [] : m[group];
}
const articleURL = (r) => "https://es.wikipedia.org/?curid=" + encodeURIComponent(r.pageid);
function minutes(t) {
  const [h, m] = t.trim().split(":").map(Number);
  return h * 60 + m;
}
function activityFields(m, v, draft) {
  const current =
    m.days.find((d) => d.id === (draft?.target || v.target)) ||
    m.days.find((d) => d.date === S.day) ||
    m.days[0];
  const date = field("Fecha", "date", draft?.date || current.date, "date", {
    min: m.start_date,
    max: m.end_date,
    required: true,
  });
  const plans = h("div");
  function sync() {
    const days = m.days.filter((d) => d.date === date.lastChild.value);
    plans.replaceChildren(
      days.length > 1
        ? field(
            "Plan existente",
            "target",
            current.id,
            days.map((d) => [d.id, d.plan + " · " + d.title]),
          )
        : h("input", { type: "hidden", name: "target", value: days[0]?.id || "" }),
    );
  }
  date.oninput = date.onchange = sync;
  sync();
  const [start, end] = v.time.split(/[-–—]/);
  return [
    input("name", v.name, "activities", m),
    date,
    plans,
    notice("Hora local · " + m.timezone),
    field("Hora de inicio", "time", start === "Sin hora" ? "" : start.trim(), "time"),
    field(
      "Duración opcional (minutos)",
      "duration",
      end ? (minutes(end) - minutes(start) + 1440) % 1440 : "",
      "number",
      { min: 1, max: 1439 },
    ),
    input("place", v.place, "activities", m),
    field("Descripción", "description", v.description || "", "area"),
    field("Estado", "status", v.status, [
      ["pending", "Prevista"],
      ["optional", "Opcional"],
      ["cancelled", "Cancelada"],
      ...(!["pending", "optional", "cancelled"].includes(v.status)
        ? [[v.status, status(v.status)]]
        : []),
    ]),
  ];
}
export function editor(group, item, section = "", seed = {}) {
  check(S.admin, "Solo el ADMIN puede editar el viaje.");
  const m = S.m,
    existing = group === "trip" ? m : group === "accommodation" ? m.accommodation : item;
  const v = {
    date: m.start_date,
    city: m.city,
    plan: "A",
    time: group === "activities" ? "" : "12:00",
    day: "Todos",
    status: "pending",
    ...seed,
    ...existing,
    lat: existing?.coords?.[0] ?? seed.lat,
    lon: existing?.coords?.[1] ?? seed.lon,
  };
  const key = JSON.stringify([group, section, existing?.id || existing?.name || seed.place || "new"]);
  return [
    goBack(),
    head(
      group === "activities"
        ? existing
          ? "Editar actividad"
          : "Añadir actividad"
        : group === "days" && !existing
          ? "Crear jornada o plan alternativo"
          : names[group],
      m.title,
    ),
    group !== "activities" &&
      notice("Información común. No incluyas localizadores, códigos ni datos privados."),
    h(
      "section",
      "panel stack admin-group",
      form(
        group === "activities"
          ? activityFields(m, v, S.p.drafts[key]?.values)
          : [
              group === "days" &&
                !existing &&
                notice(
                  "Si ya existe la jornada, se creará otra alternativa. Para una visita usa Añadir actividad.",
                ),
              fields[group].split(" ").map((k) => input(k, v[k], group, m)),
            ],
        group === "activities" ? "Guardar actividad" : "Guardar cambios",
        async (data) => {
          normalize(data);
          if (
            group === "activities" &&
            existing &&
            existing.status !== "cancelled" &&
            data.status === "cancelled" &&
            !(await ask("Cancelar actividad", existing.name, "Confirmar", true, true))
          )
            return;
          const chosenDate = data.date;
          let focusId;
          await edit((next) => {
            if (group === "trip" || group === "accommodation") {
              if (group === "trip" && !data.cover) {
                delete data.cover;
                delete next.cover;
              }
              Object.assign(group === "trip" ? next : next.accommodation, data);
              return;
            }
            const id = existing?.id || uid();
            if (group === "activities") {
              let dest = next.days.find((d) => d.id === data.target && d.date === data.date);
              if (!next.days.some((d) => d.date === data.date)) {
                dest = {
                  id: uid(),
                  title: data.date,
                  subtitle: "",
                  plan: "A",
                  date: data.date,
                  city: next.city,
                  activities: [],
                };
                next.days.push(dest);
              }
              if (!data.description) delete data.description;
              if (existing?.travel_mode) data.travel_mode = existing.travel_mode;
              if (existing?.recommendations) data.recommendations = existing.recommendations;
              if (!data.time) {
                check(!data.duration, "Para indicar duración elige una hora.");
                data.time = "Sin hora";
              }
              if (data.duration) {
                const end = minutes(data.time) + Number(data.duration);
                data.time +=
                  "–" +
                  String(Math.floor(end / 60) % 24).padStart(2, "0") +
                  ":" +
                  String(end % 60).padStart(2, "0");
              }
              delete data.date;
              delete data.duration;
              if (seed.recommendation && !data.place) {
                const r = seed.recommendation;
                data.place = next.places.find((p) => p.source === articleURL(r))?.id || uid();
                if (!next.places.some((p) => p.id === data.place))
                  next.places.push({
                    id: data.place,
                    name: r.title,
                    category: "Visita",
                    food: false,
                    address: "",
                    day: dest.date,
                    note: "Wikipedia",
                    source: articleURL(r),
                    ...(r.lat != null ? { coords: [r.lat, r.lon] } : {}),
                  });
              }
              check(dest, "Elige una jornada.");
              check(
                !data.place ||
                  !dest.activities.some(
                    (a) =>
                      a.id !== id &&
                      a.place === data.place &&
                      a.time === data.time &&
                      a.status !== "cancelled",
                  ),
                "Ya está programado en este plan a esa hora.",
              );
              focusId = id;
              delete data.target;
              for (const d of next.days) d.activities = d.activities.filter((a) => a.id !== id);
              dest.activities.push({ ...data, id });
              dest.activities.sort((a, b) => a.time.localeCompare(b.time));
              return;
            }
            if (group === "sections") {
              if (existing?.activity) data.activity = existing.activity;
              if (existing?.place) data.place = existing.place;
              check(safeKey(section) && section.length, "Sección no válida");
              next.sections[section] ??= [];
              if (!data.url) delete data.url;
            }
            const list = rows(next, group, section);
            const i = existing
              ? list.findIndex((x) => (existing.id ? x.id === existing.id : x.name === existing.name))
              : -1;
            if (group === "preparations")
              check(!list.some((x, j) => i !== j && x.name === data.name), "Preparativo repetido.");
            else data.id = id;
            if (group === "places") {
              if (existing?.access) data.access = existing.access;
              if (existing?.cuisine) data.cuisine = existing.cuisine;
              if (existing?.city) data.city = existing.city;
              if (existing?.country) data.country = existing.country;
            }
            if (group === "places" && existing?.place_id) data.place_id = existing.place_id;
            if (group === "places" && existing?.recommendations)
              data.recommendations = existing.recommendations;
            if (group === "days") {
              data.plan =
                existing?.plan ||
                Array.from({ length: next.days.length + 1 }, (_, i) =>
                  i < 26 ? String.fromCharCode(65 + i) : "P" + i,
                ).find((plan) => !next.days.some((d) => d.date === data.date && d.plan === plan));
              data.activities = existing?.activities || [];
              if (existing && next.selected_plans[existing.date] === existing.plan) {
                delete next.selected_plans[existing.date];
                next.selected_plans[data.date] = data.plan;
              }
            }
            if (i < 0) list.push(data);
            else list[i] = data;
            if (seed.associate) {
              const owner = [...next.places, ...next.days.flatMap((d) => d.activities)].find(
                (x) => x.id === seed.associate,
              );
              check(owner);
              owner.recommendations = [...new Set([...(owner.recommendations || []), id])];
            }
          }, key);
          if (group === "activities") {
            S.day = chosenDate;
            const dest = S.m.days.find((d) => d.activities.some((a) => a.id === focusId));
            S.viewPlans[chosenDate] = dest.plan;
            S.nav(1);
            document.getElementById("visit-" + focusId)?.scrollIntoView({ block: "center" });
          } else back();
        },
        key,
      ),
    ),
  ];
}
export function editPage(group, item, section, seed) {
  page(() => editor(group, item, section, seed));
}
export function drafts() {
  check(S.admin);
  return [
    goBack(),
    head("Borradores locales"),
    Object.entries(S.p.drafts).map(([k, d]) =>
      h(
        "details",
        "admin-group",
        h("summary", "", k + " · V" + d.version),
        Object.entries(d.values).map(([name, v]) => h("p", "", (labels[name] || name) + " · " + v)),
        adminBtn(
          "Descartar",
          async () => {
            await change((t) => delete t.personal.drafts[k]);
            refresh();
          },
          "danger",
        ),
      ),
    ),
    "Reabre la ficha correspondiente para continuar.",
  ];
}
export function historyView() {
  check(S.admin);
  return [
    goBack(),
    head("Historial de versiones"),
    S.t.history.length === 0
      ? "Sin cambios todavía."
      : S.t.history.map((m, i) =>
          h(
            "section",
            "panel stack admin-group",
            h("h3", "", "V" + m.content_version + (i === 0 ? " · Original" : "")),
            h(
              "details",
              "",
              h("summary", "", "Comparar con la actual"),
              changes(m, S.m).map((s) => h("p", "muted", s)),
            ),
            controls(
              btn("Exportar", () => S.exportMaster(m)),
              btn("Recuperar", async () => {
                if (
                  await ask(
                    "Recuperar versión",
                    "Se creará una versión nueva con estos datos comunes.",
                    "Aceptar",
                    true,
                    true,
                  )
                ) {
                  await edit((next) => {
                    delete next.cover;
                    delete next.description;
                    Object.assign(next, m);
                  });
                  refresh();
                }
              }),
            ),
          ),
        ),
  ];
}
