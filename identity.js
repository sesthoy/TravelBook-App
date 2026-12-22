import { bytes, decode } from "./files.js";
import { check, entry } from "./model.js";
const curve = { name: "ECDSA", namedCurve: "P-256" };
const algorithm = { name: "ECDSA", hash: "SHA-256" };

export async function hash(s) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(s)))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
const publicKey = (pub) => crypto.subtle.importKey("spki", decode(pub), curve, false, ["verify"]);
export const verify = async (pub, signature, message) =>
  crypto.subtle.verify(algorithm, await publicKey(pub), decode(signature), bytes(message));

// El verificador se inserta en la copia de distribución antes de publicarla.
// Una compilación sin preparar queda cerrada a altas de ADMIN.
const verifier = {"salt":"4b9f1085-b139-4e1e-9542-99eac0463cc7","digest":"IPJu9snaxRXZ7nVXeeQAt4tZQ4brB3zoDtWptv3EbmY="};
export const configured = !!verifier;
const profileKey = "tb-profile";
const attemptsKey = "tb-attempts";
export function profile() {
  const role = localStorage.getItem(profileKey);
  return role === "traveler" || (verifier && role === "admin") ? role : "";
}
export const authorized = () => profile() === "admin";
export async function requireOwner() {
  check(authorized(), "Solo el ADMIN puede modificar o distribuir este viaje.");
}
export async function createOwned(m) {
  await requireOwner();
  return entry(m);
}
export function resetProfile() {
  localStorage.removeItem(profileKey);
}
export function chooseTraveler() {
  check(!profile(), "El perfil ya está configurado.");
  localStorage.setItem(profileKey, "traveler");
}
export async function pinHash(pin, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 600000, hash: "SHA-256" },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
let checking = false;
export async function chooseAdmin(pin) {
  check(verifier, "Esta compilación aún no tiene configurado el PIN del propietario.");
  check(!profile() && !checking, "Ya hay una configuración en curso.");
  const { count, until } = JSON.parse(localStorage.getItem(attemptsKey) || '{"count":0,"until":0}');
  check(
    until <= Date.now(),
    "Demasiados intentos. Espera " + Math.ceil((until - Date.now()) / 1000) + " segundos.",
  );
  check(/^\d{4}$/.test(pin), "Introduce las cuatro cifras.");
  checking = true;
  try {
    const blocked = count >= 4;
    localStorage.setItem(
      attemptsKey,
      JSON.stringify({ count: blocked ? 0 : count + 1, until: blocked ? Date.now() + 60000 : 0 }),
    );
    check(
      (await pinHash(pin, verifier.salt)) === verifier.digest,
      blocked ? "PIN incorrecto. Espera un minuto." : "PIN incorrecto.",
    );
    check(!profile(), "El perfil ya está configurado.");
    localStorage.removeItem(attemptsKey);
    localStorage.setItem(profileKey, "admin");
  } finally {
    checking = false;
  }
}

// Evitar que una coincidencia aleatoria divulgue el PIN de ADMIN.
export async function reservedCode(code) {
  return configured && (await pinHash(code, verifier.salt)) === verifier.digest;
}
