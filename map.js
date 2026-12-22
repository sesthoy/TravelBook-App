import { h, head, btn, controls, muted, link, mapURL, card, tiny } from "./ui.js";
import { distance, locationOnce } from "./wiki.js";

// La geometría local es orientativa. Cada enlace resuelve un único tramo real.
export function leg(from, to) {
  const d = distance(from.coords, to.coords),
    mode = to.mode;
  if (mode === "flight") return ["Vuelo", null];
  if (mode === "other") return ["Traslado", null];
  if (mode === "driving") return ["En coche", "driving"];
  if (mode === "train" || mode === "transit")
    return [mode === "train" ? "Tren" : "Transporte", "transit"];
  if (d === Infinity) return ["Consultar trayecto", null];
  if (d > 3000) return ["Transporte sugerido", "transit"];
  return ["A pie", "walking"];
}
const project = ([lat, lon]) => [
  (lon + 180) / 360,
  (1 - Math.asinh(Math.tan((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180)) / Math.PI) /
    2,
];
function segment(from, to) {
  const [name, mode] = leg(from, to);
  const params = new URLSearchParams({ api: "1", origin: from.query, destination: to.query });
  if (mode) params.set("travelmode", mode);
  const href = "https://www.google.com/maps/dir/?" + params;
  return to.mode !== "flight" && href.length <= 2048 ? link(name + " ↗", href, "inline") : tiny(name);
}
export function localMap(rows, day = false) {
  const points = rows.map((r) => (r.coords ? project(r.coords) : null));
  const known = points.filter(Boolean);
  const canvas = h("canvas", {
    width: 720,
    height: 620,
    className: "geo",
    role: "img",
    ariaLabel: "Plano numerado en el orden de la lista",
  });
  const ctx = canvas.getContext("2d");
  const status = muted("Ubicación opcional"),
    details = muted(""),
    caption = tiny("");
  let me,
    center,
    zoom,
    streets = false,
    epoch = 0;
  const readout = muted("");
  const focus = btn("Centrar en mí", () => {
    center = me;
    zoom = 16;
    draw();
  });
  focus.hidden = true;
  function fit() {
    const all = me ? [...known, me] : known;
    if (!all.length) {
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
    const low = [0, 1].map((i) => Math.min(...all.map((x) => x[i]))),
      high = [0, 1].map((i) => Math.max(...all.map((x) => x[i])));
    center = low.map((a, i) => (a + high[i]) / 2);
    zoom = Math.max(
      0,
      Math.min(16, Math.floor(Math.log2(1 / Math.max(1e-8, ...high.map((v, i) => v - low[i]))))),
    );
    draw();
  }
  function draw() {
    if (!center) return;
    let incomplete = false;
    const gen = ++epoch,
      tiles = [],
      u = 256 * 2 ** zoom,
      left = center[0] * u - 180,
      top = center[1] * u - 155;
    const xy = (p) => [(p[0] * u - left) * 2, (p[1] * u - top) * 2];
    function paint() {
      if (gen !== epoch) return;
      ctx.fillStyle = "#e9eee9";
      ctx.fillRect(0, 0, 720, 620);
      ctx.strokeStyle = "#cbd8d4";
      ctx.lineWidth = 1;
      for (let i = 0; i < 720; i += 80) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 620);
        ctx.moveTo(0, i);
        ctx.lineTo(720, i);
        ctx.stroke();
      }
      for (const [img, x, y] of tiles) if (img.naturalWidth) ctx.drawImage(img, x, y, 512, 512);
      if (day)
        points.forEach((point, i) => {
          if (!point || !points[i - 1]) return;
          const walking = leg(rows[i - 1], rows[i])[1] === "walking";
          ctx.beginPath();
          ctx.moveTo(...xy(points[i - 1]));
          ctx.lineTo(...xy(point));
          ctx.strokeStyle = walking ? "#283f59" : "#925409";
          ctx.lineWidth = 5;
          ctx.setLineDash(walking ? [] : [13, 10]);
          ctx.stroke();
          ctx.setLineDash([]);
        });
      function mark(p, label, color) {
        const [x, y] = xy(p);
        ctx.beginPath();
        ctx.arc(x, y, label.length > 2 ? 28 : 21, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = "white";
        ctx.stroke();
        ctx.fillStyle = "white";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 21px system-ui";
        ctx.fillText(label, x, y, 50);
      }
      points.forEach((pt, i) => {
        if (pt) mark(pt, String(i + 1), "#283f59");
      });
      if (me) mark(me, "Tú", "#08775e");
      const scale = ((80 / 2 / u) * 40075017) / Math.cosh(Math.PI * (1 - 2 * center[1]));
      caption.textContent = incomplete
        ? "Callejero incompleto · Se conservan los puntos locales."
        : "Norte ↑ · " +
          (scale < 1000 ? Math.round(scale) + " m" : (scale / 1000).toFixed(1) + " km") +
          " por cuadrícula · " +
          (streets ? "Callejero solicitado" : "Plano local");
    }
    paint();
    if (streets && navigator.onLine) {
      for (let x = Math.floor(left / 256); x < (left + 360) / 256; x++)
        for (let y = Math.floor(top / 256); y < (top + 310) / 256; y++) {
          if (x < 0 || y < 0 || x >= 2 ** zoom || y >= 2 ** zoom) continue;
          const img = new Image();
          img.referrerPolicy = "origin";
          img.onload = paint;
          img.onerror = () => {
            incomplete = true;
            paint();
          };
          tiles.push([img, 2 * (x * 256 - left), 2 * (y * 256 - top)]);
          img.src = "https://tile.openstreetmap.org/" + zoom + "/" + x + "/" + y + ".png";
        }
    }
  }
  async function locate() {
    status.textContent = "Buscando tu posición…";
    try {
      me = project(await locationOnce());
      focus.hidden = false;
      status.textContent = "Tú · Última posición en verde";
      fit();
    } catch {
      status.textContent = "Sin ubicación. Puedes consultar los lugares igualmente.";
    }
  }
  navigator.permissions
    ?.query({ name: "geolocation" })
    .then((p) => {
      if (p.state === "granted" && canvas.isConnected) locate();
    })
    .catch(() => {});
  fit();
  canvas.onclick = (e) => {
    if (!center) return;
    const rect = canvas.getBoundingClientRect();
    center = center.map(
      (v, i) =>
        v +
        (((i ? e.clientY - rect.top : e.clientX - rect.left) / (i ? rect.height : rect.width) - 0.5) *
          (i ? 310 : 360)) /
          (256 * 2 ** zoom),
    );
    draw();
  };
  details.textContent =
    known.length +
    " de " +
    rows.length +
    " con coordenadas · Los puntos pueden coincidir. Pulsa una fila para centrarla.";
  const attribution = link(
    "© OpenStreetMap contributors",
    "https://www.openstreetmap.org/copyright",
    "inline",
  );
  attribution.hidden = true;
  const layer = btn("Cargar calles de OpenStreetMap", () => {
    streets = !streets;
    attribution.hidden = !streets;
    layer.textContent = streets ? "Ocultar calles" : "Cargar calles de OpenStreetMap";
    draw();
  });
  return [
    head(
      day ? "Mapa del día" : "Lugares en el mapa",
      day
        ? "Plan " + day.plan + " · " + day.title
        : rows.length === 1
          ? rows[0].name
          : "Resultados de Explorar",
    ),
    details,
    card(
      canvas,
      caption,
      attribution,
      readout,
      controls(
        btn(
          "−",
          () => {
            zoom = Math.max(0, zoom - 1);
            draw();
          },
          "",
          { ariaLabel: "Alejar" },
        ),
        btn(
          "+",
          () => {
            zoom = Math.min(18, zoom + 1);
            draw();
          },
          "",
          { ariaLabel: "Acercar" },
        ),
        btn("Ver todo", () => {
          readout.textContent = "";
          fit();
        }),
      ),
      day &&
        tiny(
          "Línea continua · A pie. Discontinua · Traslado. Trazado orientativo en línea recta. Abre cada tramo para ver la ruta real.",
        ),
      controls(btn("Mi ubicación", locate), focus),
      status,
      navigator.onLine
        ? [layer, tiny("Al activar las calles se consulta la zona visible en OpenStreetMap.")]
        : tiny("Sin red · Solo plano local"),
    ),
    h(
      "section",
      "panel",
      rows.map((r, i) =>
        h(
          "div",
          "map-entry",
          i > 0 && day && segment(rows[i - 1], r),
          r.coords
            ? btn(
                i + 1 + " · " + r.name,
                () => {
                  center = points[i];
                  zoom = 16;
                  readout.textContent = i + 1 + " · " + r.name;
                  draw();
                  canvas.scrollIntoView({ block: "center" });
                },
                "navrow",
              )
            : [
                h("b", "", i + 1 + " · " + r.name),
                tiny("Sin coordenadas"),
                link("Buscar en Maps", mapURL(r.query), "inline"),
              ],
        ),
      ),
    ),
  ];
}
