import {
  S,
  edit,
  refresh,
  h,
  head,
  btn,
  goBack,
  page,
  card,
  field,
  form,
  notice,
  controls,
  change,
  icon,
  tiny,
  muted,
  title,
  link,
  mapURL,
} from "./ui.js";
import { check, uid } from "./model.js";
import { optimize } from "./files.js";
import { image } from "./personal.js";
import { editPage } from "./editor.js";
export function distance(a, b) {
  if (!a || !b) return Infinity;
  const r = Math.PI / 180;
  return Math.round(
    12742000 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((a[0] - b[0]) * r) / 2) ** 2 +
              Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((a[1] - b[1]) * r) / 2) ** 2,
          ),
        ),
      ),
  );
}
export function locationOnce() {
  return new Promise((ok, no) => {
    const fail = () =>
      no(Error("No se pudo acceder a tu ubicación. Usa el directorio local o revisa los permisos."));
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]), fail, {
      timeout: 10000,
    });
  });
}
async function query(params, host = "es.wikipedia.org") {
  try {
    const response = await fetch(
      "https://" +
        host +
        "/w/api.php?" +
        new URLSearchParams({
          action: "query",
          format: "json",
          formatversion: 2,
          origin: "*",
          ...params,
        }),
      { credentials: "omit", signal: AbortSignal.timeout(10000) },
    );
    check(response.ok);
    const data = await response.json();
    check(data.query);
    return data.query;
  } catch {
    throw Error("Wikipedia no disponible. Usa el directorio local o añade una ficha manual.");
  }
}
const article = (p) => "https://es.wikipedia.org/?curid=" + encodeURIComponent(p.pageid);
function attribution(p) {
  return controls(
    link("Wikipedia · autores", article(p)),
    link("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/deed.es"),
  );
}
function result(p, owner, day) {
  return card(
    title(p.title),
    muted(
      p.snippet?.replace(/<[^>]*>/g, "") || "Artículo de Wikipedia · Ver ficha para leer el resumen",
    ),
    controls(
      ...[false, true].map((dir) =>
        link(dir ? "Ir" : "Mapa", mapURL(p.lat != null ? [p.lat, p.lon].join(",") : p.title, dir)),
      ),
    ),
    S.admin &&
      btn("Añadir al itinerario", () =>
        editPage("activities", null, "", { name: p.title, recommendation: p, target: day?.id }),
      ),
    owner &&
      S.admin &&
      btn("Añadir como recomendación", async () => {
        await edit((m) => {
          let place = m.places.find((x) => x.source === article(p) || x.name === p.title);
          if (!place) {
            place = {
              id: uid(),
              name: p.title,
              ...(p.lat != null ? { coords: [p.lat, p.lon] } : {}),
              category: "Visita",
              food: false,
              address: "",
              source: article(p),
              day: day?.date || "Todos",
              note: "Wikipedia",
            };
            m.places.push(place);
          }
          const x = [...m.places, ...m.days.flatMap((d) => d.activities)].find(
            (v) => v.id === owner.id,
          );
          check(!x.recommendations?.includes(place.id), "Ya está recomendado.");
          x.recommendations = [...(x.recommendations || []), place.id];
        });
        refresh();
      }),
    p.dist != null && tiny(Math.round(p.dist) + " m en línea recta"),
    controls(
      btn("Ver ficha", async () => {
        const data = await query({
          pageids: p.pageid,
          prop: "extracts|coordinates|pageimages",
          exintro: 1,
          explaintext: 1,
          exchars: 850,
          piprop: "name",
        });
        const info = data.pages[0],
          coord = info.coordinates?.[0];
        page(() => [
          goBack(),
          head(info.title),
          card(
            h("p", "", info.extract || "Sin resumen."),
            attribution(info),
            link("Mapa", mapURL(coord ? [coord.lat, coord.lon].join(",") : info.title)),
            S.admin &&
              btn("Añadir lugar", () =>
                editPage("places", null, "", {
                  name: info.title,
                  wiki: info.title,
                  source: article(info),
                  note: (info.extract || "") + " · Wikipedia, CC BY-SA 4.0 · " + article(info),
                  lat: coord?.lat,
                  lon: coord?.lon,
                }),
              ),
          ),
        ]);
      }),
      link("Wikipedia", article(p)),
    ),
  );
}
export function discover() {
  const results = h("div");
  const q = field("Nombre del lugar", "q", "", "text", { required: true });
  return [
    goBack(),
    head("Descubrir un lugar"),
    card(
      form([q], "Buscar en Wikipedia", async ({ q }) => {
        const data = await query({ list: "search", srsearch: q, srlimit: 8 });
        results.replaceChildren(
          ...(data.search.length ? data.search.map((x) => result(x)) : ["Sin resultados."]),
        );
      }),
      controls(
        btn("Buscar en Maps", () =>
          window.open(mapURL(q.querySelector("input").value), "_blank", "noopener,noreferrer"),
        ),
        S.admin &&
          btn("Añadir manualmente", () =>
            editPage("places", null, "", { name: q.querySelector("input").value }),
          ),
      ),
      muted(
        "Solo se envía la consulta al pulsar buscar. Sin conexión puedes usar el directorio local.",
      ),
    ),
    results,
  ];
}
export function contextMap(kind, p, destination) {
  if (!p?.coords) return mapURL(kind + " cerca de " + destination);
  const center = p.coords.join(",");
  const query = kind + " cerca de " + [p.name, p.address, center].filter(Boolean).join(", ");
  return "https://www.google.com/maps/search/" + encodeURIComponent(query) + "/@" + center + ",15z";
}
export function nearby(p, destination, placeRow, owner, day) {
  const list = h("div", { ariaLive: "polite" });
  const local = (coords) =>
    S.m.places
      .filter((x) => x.id !== p?.id && distance(coords, x.coords) <= 1000)
      .sort((a, b) => distance(coords, a.coords) - distance(coords, b.coords))
      .slice(0, 5)
      .map((x) => placeRow(x, distance(coords, x.coords) + " m en línea recta"));
  const load = async (coords) => {
    list.replaceChildren(...local(coords), "Consultando Wikipedia…");
    try {
      const data = await query({
        list: "geosearch",
        gscoord: coords.join("|"),
        gsradius: 1000,
        gslimit: 8,
      });
      list.replaceChildren(...local(coords), ...data.geosearch.map((x) => result(x, owner, day)));
      if (!list.childNodes.length) list.append("Sin resultados.");
    } catch (e) {
      list.replaceChildren(...local(coords), notice(e.message));
    }
  };
  list.append(...local(p?.coords));
  return card(
    title("Recomendados cerca"),
    muted("Radio de 1 km. Al pulsar, se envían las coordenadas a Wikipedia."),
    controls(
      p?.coords && btn("Desde este lugar", () => load(p.coords)),
      btn("Usar mi ubicación", async () => load(await locationOnce())),
      link("Ver en Maps", contextMap("lugares de interés", p, destination)),
      btn("Directorio local", () => S.nav(3)),
    ),
    list,
    p && visual(p),
  );
}
export function spotArt(p) {
  const asset = S.t.art[p.id];
  return h("div", "spotart", asset ? image(asset.blob, p.name) : icon("pin"));
}
function visual(p) {
  const box = h("div");
  const show = () => {
    const a = S.t.art[p.id];
    if (a)
      box.replaceChildren(
        image(a.blob, p.name),
        tiny("Imagen reducida · " + a.author),
        controls(link("Wikimedia Commons", a.source), link(a.license, a.url)),
      );
  };
  const load = async () => {
    const trip = S.id;
    const data = await query({
      titles: p.wiki || p.name,
      redirects: 1,
      prop: "pageimages",
      piprop: "name",
    });
    const name = data.pages[0].pageimage;
    check(name, "No hay imagen disponible.");
    const info = await query(
      { titles: "File:" + name, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: 640 },
      "commons.wikimedia.org",
    );
    const i = info.pages[0].imageinfo?.[0],
      meta = i?.extmetadata,
      license = meta?.LicenseShortName?.value,
      url = meta?.LicenseUrl?.value;
    const author = meta?.Artist?.value?.replace(/<[^>]*>/g, "").trim();
    check(
      author &&
        /^(CC BY(-SA)? [1-4]\.0|CC0( 1\.0)?)$/.test(license) &&
        /^https:\/\/creativecommons.org\//.test(url) &&
        /^https:\/\/commons.wikimedia.org\//.test(i.descriptionurl) &&
        /^https:\/\/upload.wikimedia.org\//.test(i.thumburl),
      "No se pudo comprobar licencia y autor.",
    );
    const r = await fetch(i.thumburl, {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    check(r.ok, "Imagen no disponible.");
    const blob = await optimize(await r.blob(), 640);
    check(trip === S.id && box.isConnected);
    await change((t) => {
      check(Object.keys(t.art).length < 150, "Límite de 150 imágenes de referencia.");
      t.art[p.id] = { blob, author, license, url, source: i.descriptionurl };
    });
    show();
  };
  box.append(btn("Buscar foto libre en Wikimedia", load));
  show();
  return box;
}
