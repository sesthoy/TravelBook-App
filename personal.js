import {
  S,
  icon,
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
  grid,
  notice,
  controls,
  refresh,
  change,
  edit,
  select,
  toggle,
  tiny,
  muted,
  title,
  tell,
  run,
  ask,
  download,
} from "./ui.js";
import { check, uid, MB } from "./model.js";
import { dataURL, fromURL, documentBlob, filename } from "./files.js";

export function image(blob, alt) {
  const url = URL.createObjectURL(blob);
  const release = () => URL.revokeObjectURL(url);
  return h("img", { src: url, alt, className: "memoryphoto", onload: release, onerror: release });
}
export function limits(t) {
  check(
    t.docs.length <= 200 &&
      t.mem.length <= 500 &&
      (t.journal?.days.reduce((n, d) => n + d.photos.length, 0) || 0) <= 10000,
    "Máximo 200 documentos y 500 recuerdos anteriores y 10 000 fotos por viaje.",
  );
  const size = [
    ...t.docs.map((x) => x.blob),
    ...t.mem.map((x) => x.photo),
    ...(t.journal?.days.flatMap((d) => d.photos) || []),
  ].reduce((n, b) => n + (b?.size || 0), 0);
  check(size <= 90 * MB, "Los adjuntos superan 90 MiB. Conserva una copia externa.");
}
const categories = ["Vuelos", "Alojamiento", "Entradas", "Transporte", "Seguros", "Otros"];
function sharedLink(doc) {
  return btn(
    [
      icon("doc"),
      h("div", "grow", h("b", "", doc.name), tiny("Común · " + doc.category)),
      icon("arrow"),
    ],
    async () => {
      const blob = await fromURL(doc.data);
      await ask(
        doc.name,
        [
          blob.type.startsWith("image/") && image(blob, doc.name),
          btn("Abrir", () => {
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener");
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          }),
          btn("Descargar", () => download(doc.name, blob)),
        ],
        "Cerrar",
        false,
      );
    },
    "navrow",
  );
}
function openDoc(doc, info = "") {
  return btn(
    [
      icon("doc"),
      h("div", "grow", h("b", "", doc.name), tiny(info || doc.blob.type.split("/")[1].toUpperCase())),
      icon("arrow"),
    ],
    () => {
      if (doc.blob.type.startsWith("image/"))
        return ask(doc.name, image(doc.blob, doc.name), "Cerrar", false);
      const a = h("a", {
        href: URL.createObjectURL(doc.blob),
        rel: "noopener noreferrer",
        target: "_blank",
      });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    },
    "navrow",
  );
}
export const sectionRef = (k, x) => x.id || "section:" + JSON.stringify([k, x.name]);
export function attached(...ids) {
  return [
    ...(S.m.common_docs || []).filter((x) => x.ref && ids.includes(x.ref)).map(sharedLink),
    ...S.t.docs.filter((doc) => doc.ref && ids.includes(doc.ref)).map((doc) => openDoc(doc)),
  ];
}
export function docs(ref = "", category = "Todos") {
  const input = h("input", {
    type: "file",
    multiple: true,
    accept: "application/pdf,image/png,image/jpeg,image/webp",
  });
  const filter = select(
    "category",
    ["Todos", ...categories],
    ref && S.t.docs.some((x) => x.ref === ref && x.category !== category)
      ? "Todos"
      : categories.includes(category)
        ? category
        : "Todos",
    () => render(),
  );
  const m = S.m;
  const targets = [
    ...m.flights,
    m.accommodation,
    ...m.days.flatMap((d) => d.activities),
    ...m.places,
    ...Object.entries(m.sections).flatMap(([k, items]) =>
      items.map((x) => ({ ...x, id: sectionRef(k, x) })),
    ),
  ].filter((x) => x.id);
  const choices = targets.map((x) => [
    x.id,
    x.name + " · " + (x.date || x.category || x.id) + " " + (x.time || ""),
  ]);
  if (ref && !targets.some((x) => x.id === ref)) choices.push([ref, ref]);
  const assoc = select("association", [["", "Sin asociación"], ...choices], ref, () => render());
  const list = h("div", "stack");
  const shared =
    (existing = null) =>
    async () => {
      const title = h("input", { value: existing?.name || "" }),
        upload = h("input", {
          type: "file",
          accept: "image/jpeg,image/png,image/webp,application/pdf",
        }),
        assoc = select("ref", [["", "Sin asociación"], ...choices], existing?.ref || ref),
        group = select("category", categories, existing?.category || category);
      if (
        !(await ask(
          "Documento común",
          [
            notice(
              "Se enviará a todos en cada actualización y quedará en el historial. Elige un archivo público sin datos personales ni metadatos privados. Máximo 1 MiB.",
            ),
            h("label", "", "Nombre", title),
            h("label", "", "Categoría", group),
            h("label", "", "Asociación", assoc),
            h("label", "", "Archivo", upload),
          ],
          "Incluir para todos",
          true,
          true,
        ))
      )
        return;
      const file = upload.files[0];
      check(file || existing, "Elige un archivo público.");
      check(!file || file.size <= MB, "El documento supera 1 MiB.");
      const item = {
        id: existing?.id || uid(),
        name: title.value.trim() || file?.name || existing.name,
        category: group.value,
        ref: assoc.value,
        data: file ? await dataURL(await documentBlob(file)) : existing.data,
      };
      await edit((m) => {
        m.common_docs = [...(m.common_docs || []).filter((d) => d.id !== item.id), item];
      });
      refresh();
    };

  function docMenu(doc) {
    const panel = h(
      "div",
      { className: "admin-actions", hidden: true },
      btn("Editar documento", shared(doc)),
      btn(
        "Eliminar",
        async () => {
          if (await ask("Eliminar documento común", doc.name, "Eliminar")) {
            await edit((m) => (m.common_docs = m.common_docs.filter((x) => x.id !== doc.id)));
            refresh();
          }
        },
        "danger",
      ),
    );
    const b = btn(
      "+",
      () => {
        panel.hidden = !panel.hidden;
        b.textContent = panel.hidden ? "+" : "−";
        b.ariaExpanded = String(!panel.hidden);
      },
      "admin-plus icon-btn",
      { ariaLabel: "Gestionar " + doc.name },
    );
    return [b, panel];
  }
  function render() {
    const docs = S.t.docs;
    list.replaceChildren(
      ...categories
        .filter((c) => docs.some((d) => d.category === c))
        .map((c) =>
          card(
            h("h3", "", c),
            docs
              .filter((d) => d.category === c)
              .map((doc) =>
                h(
                  "div",
                  "document",
                  openDoc(
                    doc,
                    [
                      targets.find((x) => x.id === doc.ref)?.name ||
                        (doc.ref ? "Referencia anterior" : "Sin asociación"),
                      targets.find((x) => x.id === doc.ref)?.date,
                      doc.blob.type.split("/")[1].toUpperCase(),
                      Math.ceil(doc.blob.size / 1024) + " KB",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  ),
                  h(
                    "details",
                    "menu",
                    h("summary", { ariaLabel: "Opciones de " + doc.name }, "•••"),
                    btn("Renombrar", async () => {
                      const input = h("input", { value: doc.name });
                      if (
                        (await ask(
                          "Nombre del documento",
                          h("label", "", "Nombre", input),
                          "Guardar",
                        )) &&
                        input.value.trim()
                      ) {
                        await change(
                          (t) => (t.docs.find((d) => d.id === doc.id).name = input.value.trim()),
                        );
                        render();
                      }
                    }),
                    btn("Cambiar asociación", async () => {
                      const picker = select("ref", [["", "Sin asociación"], ...choices], doc.ref);
                      if (
                        await ask(
                          "Asociación del documento",
                          h("label", "", "Vincular a", picker),
                          "Guardar",
                        )
                      ) {
                        await change((t) => (t.docs.find((x) => x.id === doc.id).ref = picker.value));
                        render();
                      }
                    }),
                    btn("Descargar", () => download(filename(doc), doc.blob)),
                    btn(
                      "Eliminar",
                      async () => {
                        if (await ask("Eliminar copia interna", "El original externo se conserva.")) {
                          await change((t) => (t.docs = t.docs.filter((x) => x.id !== doc.id)));
                          render();
                        }
                      },
                      "danger",
                    ),
                  ),
                ),
              ),
          ),
        ),
    );
    if (!docs.length) list.append(muted("Sin documentos para esta selección."));
  }
  render();
  const add = async () => {
    const files = [...input.files],
      id = S.id,
      ref = assoc.value,
      category = filter.value === "Todos" ? "Otros" : filter.value;
    check(files.length > 0 && files.length <= 20, "Selecciona entre 1 y 20 archivos.");
    const docs = [];
    for (const file of files)
      docs.push({ name: file.name, id: uid(), ref, category, blob: await documentBlob(file) });
    check(id === S.id);
    await change((t) => {
      t.docs.push(...docs);
      limits(t);
    });
    input.value = "";
    render();
    tell("Documentos guardados.");
  };
  return [
    goBack(),
    head("Documentos", S.m.title + " · En este dispositivo"),
    h(
      "details",
      { open: !!ref },
      h("summary", "btn primary", "Añadir documento personal"),
      muted("PDF, JPEG, PNG o WebP hasta 12 MiB. Abre solo archivos de confianza."),
      h("label", "", "Categoría", filter),
      h("label", "", "Asociar nuevo documento a (opcional)", assoc),
      h("label", "", "Seleccionar archivos", input),
      btn("Guardar documento", add, "primary"),
    ),
    list,
    (S.admin || m.common_docs?.length > 0) &&
      card(
        h("h2", "", "Documentos comunes"),
        (m.common_docs || []).map((doc) =>
          h("div", "managed", sharedLink(doc), S.admin && docMenu(doc)),
        ),
        S.admin && adminBtn("Añadir documento común", shared()),
      ),
    notice("Conserva los originales. Esta carpeta existe solo en el navegador."),
  ];
}
