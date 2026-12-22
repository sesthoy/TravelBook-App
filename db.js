// Un agregado por viaje. IndexedDB conserva los Blob sin codificarlos en JSON.
// La revisión evita sobrescribir una edición o resucitar un borrado de otra pestaña.
import { authorized } from "./identity.js";
let connection;
export async function openDB() {
  connection = await new Promise((resolve, reject) => {
    const r = indexedDB.open(
      location.pathname === "/alta/" || location.pathname === "/alta/index.html"
        ? "travelbook-provision"
        : "travelbook",
      2,
    );
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 2) r.result.createObjectStore("identities");
      if (e.oldVersion < 1) r.result.createObjectStore("trips");
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(Error("Cierra otras ventanas de TravelBook."));
    r.onsuccess = () => resolve(r.result);
  });
  connection.onversionchange = () => connection.close();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction("trips");
    const rows = tx.objectStore("trips").getAll();
    tx.oncomplete = () => {
      resolve(new Map(rows.result.map((t) => [t.master.id, t])));
    };
    tx.onabort = () => reject(tx.error);
  });
}
export async function commit(previous, next, envelope) {
  // Para un VIAJERO, la autorización solo vale para los bytes que confirmó.
  const changed =
    previous &&
    next &&
    (JSON.stringify(previous.master) !== JSON.stringify(next.master) || previous.trust !== next.trust);
  if (changed) {
    if (
      previous.master.id !== next.master.id ||
      next.master.content_version <= previous.master.content_version
    )
      throw Error("La versión del viaje no es válida.");
    if (!authorized()) {
      const { confirmedUpdate } = await import("./transfer.js");
      if (!confirmedUpdate(envelope, previous, next))
        throw Error("Falta confirmar los cambios del viaje.");
    }
  }
  const id = (next || previous).master.id;
  if (next) next.revision = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction("trips", "readwrite");
    const store = tx.objectStore("trips");
    let failure;
    const read = store.get(id);
    read.onsuccess = () => {
      if (
        !!read.result !== !!previous ||
        read.result?.revision !== previous?.revision ||
        (previous &&
          (JSON.stringify(previous.master) !== JSON.stringify(read.result.master) ||
            previous.trust !== read.result.trust))
      ) {
        failure = Error("El viaje cambió en otra ventana. Recarga antes de continuar.");
        tx.abort();
      } else if (next) store.put(next, id);
      else store.delete(id);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure || tx.error);
  });
}
