// Las extensiones solo orientan al selector. Se comprueba siempre el contenido.
import { MB, object, parse, master } from "./model.js";
export const travelTypes = ".json,application/json,.travelbook,application/octet-stream";
const failure = {
  access: "No se puede acceder al archivo. Guárdalo en Descargas o Archivos y vuelve a elegirlo.",
  read: "No se pudo leer el archivo. Descárgalo en este teléfono y vuelve a seleccionarlo.",
  empty: "El archivo está vacío. Vuelve a descargar el adjunto del viaje.",
  short: "El archivo parece incompleto. Espera a que termine la descarga o pide otra copia.",
  large: "El archivo supera 4 MiB. Pide al ADMIN un envío más pequeño.",
  wrong: "Elige el archivo del viaje, no el mensaje de WhatsApp ni una foto.",
  backup:
    "Es una copia privada. Si es tuya, usa Restaurar copia privada (.zip). Para el viaje elige el adjunto del ADMIN.",
  zip: "Este ZIP no es un viaje. Elige el archivo de viaje que envió el ADMIN.",
  encoding: "Texto ilegible. Pide el archivo original sin editar ni convertir.",
  json: "JSON inválido o con campos no permitidos. Solicita otra copia al ADMIN.",
  format:
    "Formato de viaje incompatible. Pide al ADMIN el archivo generado con Enviar viaje o Enviar cambios.",
  version:
    "Esta versión del archivo no es compatible. Actualiza TravelBook o pide al ADMIN un envío compatible.",
  integrity: "No coincide la comprobación de integridad. Solicita otra copia del archivo original.",
  data: "Hay datos de viaje no válidos. Pide al ADMIN revisar el maestro y volver a generar el envío.",
  zone: "No se reconoce la zona horaria del viaje. Actualiza el navegador o consulta al ADMIN.",
  limit: "El contenido del viaje supera los límites admitidos. Pide al ADMIN reducir los adjuntos.",
  browser:
    "El navegador no puede procesar este viaje. Actualiza el navegador y abre TravelBook desde su icono.",
  crypto:
    "El navegador no puede verificar el archivo. Abre TravelBook desde su icono o en un navegador actualizado con HTTPS.",
  share: "No se recibió el adjunto. Guárdalo en Descargas o Archivos y selecciónalo desde TravelBook.",
};
export function problem(key) {
  // Nunca se presentan rutas, valores del JSON ni errores del proveedor.
  throw new Error(failure[key] + " (TB-" + key.toUpperCase() + ")");
}
function denied(e) {
  return ["NotAllowedError", "SecurityError", "NotFoundError"].includes(e?.name);
}
export async function readBytes(file) {
  let buf;
  if (typeof file.arrayBuffer === "function") {
    try {
      buf = await file.arrayBuffer();
    } catch (e) {
      if (denied(e)) problem("access");
    }
  }
  // Algunos proveedores de documentos devuelven un búfer vacío o rechazan la primera lectura.
  if ((!buf || buf.byteLength !== file.size) && typeof FileReader === "function") {
    try {
      buf = await new Promise((ok, fail) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = r.onabort = () => fail(r.error);
        r.readAsArrayBuffer(file);
      });
    } catch (e) {
      problem(denied(e) ? "access" : "read");
    }
  }
  if (!buf || !buf.byteLength) problem("read");
  if (buf.byteLength !== file.size) problem("short");
  return buf;
}
function isZip(b) {
  return b[0] === 80 && b[1] === 75 && b[2] === 3 && b[3] === 4;
}
export async function readTrip(file) {
  if (!file.size) problem("empty");
  const large = file.size > 4 * MB;
  const buf = await readBytes(large ? file.slice(0, 64) : file);
  const bytes = new Uint8Array(buf);
  if (isZip(bytes)) {
    const name = "travelbook-backup.json";
    const own =
      bytes[26] === name.length &&
      bytes[27] === 0 &&
      String.fromCharCode(...bytes.slice(30, 30 + name.length)) === name;
    problem(own ? "backup" : "zip");
  }
  if (large) problem("large");
  if (typeof TextDecoder !== "function" || typeof TextEncoder !== "function") problem("browser");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf).trim();
  } catch {
    problem("encoding");
  }
  if (!text) problem("empty");
  if (!text.startsWith("{")) problem("wrong");
  if (!text.endsWith("}")) problem("short");
  let raw;
  try {
    raw = parse(text);
  } catch {
    problem("json");
  }
  if (raw?.format === "travelbook-backup") problem("backup");
  return raw;
}
export async function readBackup(file) {
  if (!file?.size) problem("empty");
  if (file.size > 151 * MB) throw Error("La copia supera 151 MiB.");
  const buf = await readBytes(file);
  if (!isZip(new Uint8Array(buf)))
    throw Error(
      "Esta opción requiere tu copia privada ZIP. Para un viaje pulsa Recibir mi viaje o Recibir viaje o cambios.",
    );
  return buf;
}
export function validateTrip(value) {
  if (!object(value) || !("schema_version" in value)) problem("format");
  if (value.schema_version !== "1.0") problem("version");
  try {
    return master(value);
  } catch (e) {
    if (e.message === "Zona horaria no válida") problem("zone");
    if (e.message === "Viaje demasiado grande.") problem("limit");
    problem("data");
  }
}
