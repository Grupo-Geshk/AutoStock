// Catálogo de categorías editable: categorías → subcategorías → campos del
// formulario de alta. Se amplía sin reprogramar: lo que se agrega aquí aparece
// al instante en el alta, la ficha y la búsqueda por medidas. Lo edita
// Administración; el resto lo consulta.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Plus, Pencil, Trash2, ArrowUp, ArrowDown, FlaskConical, Ruler, Type, List, Lock, MapPin, ExternalLink, ClipboardCheck } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { Card, SectionTitle, Pill, RuleNote } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import NewPartGateway from "@/components/catalog/NewPartGateway";
import { useRole } from "@/lib/role";
import { KNOWN_UNITS, unitLabel, slug, fieldsFor } from "@/lib/catalog";

export default function CatalogSettings() {
  const { state } = useDemo();
  const { can } = useRole();
  const edit = can.approve;
  const catalog = state.catalog;
  const [catId, setCatId] = useState(catalog.categories[0].id);
  const cat = catalog.categories.find((c) => c.id === catId) ?? catalog.categories[0];
  const [modal, setModal] = useState(null); // { kind: "cat" | "sub" | "field", ... }
  const [trying, setTrying] = useState(null); // preset del formulario de alta

  const counts = useMemo(() => {
    const by = {};
    for (const p of state.products) {
      by[p.catId] = (by[p.catId] || 0) + 1;
      by[p.subId] = (by[p.subId] || 0) + 1;
    }
    return by;
  }, [state.products]);

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/catalogo" className="hover:text-brand">Catálogo</Link>
        <ChevronRight size={14} />
        <span className="text-foreground">Categorías y campos</span>
      </nav>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          Al crear un repuesto, el empleado elige categoría y subcategoría y el formulario pide solo estos campos. Las medidas
          guardan su número y su unidad. Agregar o quitar campos no reprograma nada ni borra lo que ya tienen las fichas.
        </p>
        {edit ? (
          <button className={`${modalStyles.primary} shrink-0`} onClick={() => setModal({ kind: "cat" })}>
            <Plus size={16} /> Nueva categoría
          </button>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
            <Lock size={14} aria-hidden="true" /> Solo Administración modifica el catálogo
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
        {/* Categorías */}
        <div>
          <label className="lg:hidden">
            <span className="sr-only">Categoría</span>
            <select className={modalStyles.input} value={cat.id} onChange={(e) => setCatId(e.target.value)}>
              {catalog.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.subs.length})</option>
              ))}
            </select>
          </label>
          <ul className="hidden overflow-hidden rounded-2xl border border-border bg-card lg:block">
            {catalog.categories.map((c) => {
              const on = c.id === cat.id;
              return (
                <li key={c.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => setCatId(c.id)}
                    className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition-colors ${on ? "bg-brand-muted/70 font-semibold text-brand" : "text-foreground hover:bg-muted/50"}`}
                  >
                    <span className="min-w-0">{c.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{counts[c.id] || 0} {counts[c.id] === 1 ? "pieza" : "piezas"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Detalle de la categoría */}
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title={cat.name}
              subtitle={cat.examples}
              action={
                edit && (
                  <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setModal({ kind: "cat", cat })}>
                    <Pencil size={15} /> Editar
                  </button>
                )
              }
            />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Ubicación sugerida:</span>
              {cat.shelves.length ? cat.shelves.map((s) => <Shelf key={s} code={s} />) : <span className="text-muted-foreground">sin sugerencia</span>}
              {cat.system && <Pill tone="brand" dot={false}>Medidas en mm o pulgadas, sin mezclarlas</Pill>}
            </div>
            <div className="mt-5">
              <h3 className="text-sm font-semibold">Campos comunes a toda la categoría</h3>
              <FieldList catId={cat.id} subId={null} fields={cat.fields} edit={edit} onEdit={setModal} empty="Ninguno: cada subcategoría pide los suyos." />
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Subcategorías</h2>
            {edit && (
              <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setModal({ kind: "sub", catId: cat.id })}>
                <Plus size={15} /> Agregar subcategoría
              </button>
            )}
          </div>
          <ul className="space-y-3">
            {cat.subs.map((s) => (
              <li key={s.id}>
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-foreground">{s.name}</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {counts[s.id] || 0} {counts[s.id] === 1 ? "pieza" : "piezas"} · {fieldsFor(catalog, cat.id, s.id).length} campos en el alta
                        {s.shelves && <> · ubicación {s.shelves.join(", ")}</>}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {can.parts && (
                        <button className={`${modalStyles.secondary} h-8 px-2.5 text-xs`} onClick={() => setTrying({ catId: cat.id, subId: s.id })} title="Abre el formulario de alta de esta subcategoría">
                          <FlaskConical size={14} /> Ver el formulario
                        </button>
                      )}
                      {edit && (
                        <button className={`${modalStyles.secondary} h-8 px-2.5 text-xs`} onClick={() => setModal({ kind: "sub", catId: cat.id, sub: s })}>
                          <Pencil size={14} /> Editar
                        </button>
                      )}
                    </div>
                  </div>
                  <FieldList catId={cat.id} subId={s.id} fields={s.fields} edit={edit} onEdit={setModal} inherited={cat.fields} empty={cat.fields.length ? "Solo los campos comunes de la categoría." : "No pide datos técnicos."} />
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <AcceptanceTests onTry={can.parts ? setTrying : null} />

      <CategoryModal open={modal?.kind === "cat"} onClose={() => setModal(null)} cat={modal?.cat} onCreated={setCatId} />
      <SubModal open={modal?.kind === "sub"} onClose={() => setModal(null)} catId={modal?.catId} sub={modal?.sub} system={!!cat.system} />
      <FieldModal open={modal?.kind === "field"} onClose={() => setModal(null)} {...(modal?.kind === "field" ? modal : {})} system={!!cat.system} />
      <NewPartGateway open={!!trying} onClose={() => setTrying(null)} startAt="form" preset={trying ?? undefined} />
    </div>
  );
}

const Shelf = ({ code }) => (
  <span className="code inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
    <MapPin size={12} aria-hidden="true" /> {code}
  </span>
);

// Descripción corta del tipo de campo
function typeOf(f) {
  if (f.type === "measure") {
    const u = Array.isArray(f.units) ? f.units.map(unitLabel).join(" / ") : f.units === "system" ? "mm o pulg (según sistema)" : Object.values(f.units).map(unitLabel).join(" o ");
    return { Icon: Ruler, text: `Medida · ${u}` };
  }
  if (f.type === "select") return { Icon: List, text: `Lista · ${f.options.join(", ")}` };
  return { Icon: Type, text: f.placeholder ? `Texto · ej. ${f.placeholder}` : "Texto" };
}

function FieldList({ catId, subId, fields, edit, onEdit, inherited = [], empty }) {
  const { dispatch } = useDemo();
  const save = (next) => dispatch({ type: "catalog/setFields", catId, subId, fields: next });
  const move = (i, d) => {
    const next = [...fields];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    save(next);
  };
  return (
    <div className="mt-2">
      {fields.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {fields.map((f, i) => {
            const t = typeOf(f);
            const overrides = inherited.some((x) => x.key === f.key);
            return (
              <li key={f.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                <t.Icon size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-medium text-foreground">{f.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {t.text}
                    {overrides && " · reemplaza el campo común"}
                  </span>
                </span>
                {edit ? (
                  <button
                    type="button"
                    onClick={() => save(fields.map((x) => (x.key === f.key ? { ...x, req: !x.req } : x)))}
                    className="pressable rounded-full"
                    title="Cambiar entre obligatorio y opcional"
                  >
                    <Pill tone={f.req ? "amber" : "neutral"}>{f.req ? "Obligatorio" : "Opcional"}</Pill>
                  </button>
                ) : (
                  <Pill tone={f.req ? "amber" : "neutral"}>{f.req ? "Obligatorio" : "Opcional"}</Pill>
                )}
                {edit && (
                  <span className="flex items-center">
                    <IconBtn label="Subir" disabled={i === 0} onClick={() => move(i, -1)} Icon={ArrowUp} />
                    <IconBtn label="Bajar" disabled={i === fields.length - 1} onClick={() => move(i, 1)} Icon={ArrowDown} />
                    <IconBtn label="Editar campo" onClick={() => onEdit({ kind: "field", catId, subId, field: f, fields })} Icon={Pencil} />
                    <IconBtn label="Quitar campo" danger onClick={() => save(fields.filter((x) => x.key !== f.key))} Icon={Trash2} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {edit && (
        <button type="button" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline" onClick={() => onEdit({ kind: "field", catId, subId, fields })}>
          <Plus size={15} /> Agregar campo
        </button>
      )}
    </div>
  );
}

function IconBtn({ label, Icon, onClick, disabled, danger }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`pressable grid h-8 w-8 place-items-center rounded-md disabled:opacity-30 ${danger ? "text-destructive hover:bg-destructive/5" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
    >
      <Icon size={15} />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Modales de edición
// ---------------------------------------------------------------------------
const shelvesText = (list) => (list ?? []).join(", ");
const parseShelves = (text) =>
  text
    .split(/[,\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter((x) => /^[AB]-\d{2}$/.test(x));

function CategoryModal({ open, onClose, cat, onCreated }) {
  const { state, dispatch } = useDemo();
  const [f, setF] = useState({});
  const [seen, setSeen] = useState(null);
  if (open && seen !== (cat?.id ?? "new")) {
    setSeen(cat?.id ?? "new");
    setF({ name: cat?.name ?? "", examples: cat?.examples ?? "", shelves: shelvesText(cat?.shelves), system: !!cat?.system });
  }
  if (!open && seen) setSeen(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const taken = state.catalog.categories.some((c) => c.id !== cat?.id && c.name.trim().toLowerCase() === f.name?.trim().toLowerCase());
  const save = () => {
    const id = cat?.id ?? `cat-${slug(f.name)}`;
    dispatch({ type: "catalog/saveCategory", category: { id, name: f.name.trim(), examples: f.examples.trim(), shelves: parseShelves(f.shelves), system: f.system ? ["mm", "in"] : undefined } });
    if (!cat) onCreated(id);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title={cat ? "Editar categoría" : "Nueva categoría"}
      description={cat ? "Cambiar el nombre lo actualiza en todas sus fichas." : "Después agrega sus subcategorías y los campos que pide."}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!f.name?.trim() || taken} onClick={save}>Guardar</button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre" hint={taken ? "Ya existe una categoría con ese nombre." : undefined}>
          <input className={modalStyles.input} value={f.name ?? ""} onChange={set("name")} placeholder="Ej.: Escape" />
        </ModalField>
        <ModalField label="Ejemplos" hint="Ayudan al empleado a elegir la categoría correcta.">
          <input className={modalStyles.input} value={f.examples ?? ""} onChange={set("examples")} placeholder="Silenciadores, tubos, catalizadores" />
        </ModalField>
        <ModalField label="Estantes sugeridos" hint="Separados por coma, p. ej. A-06, B-02. Almacén puede elegir otro.">
          <input className={`${modalStyles.input} code`} value={f.shelves ?? ""} onChange={set("shelves")} />
        </ModalField>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={!!f.system} onChange={(e) => setF((x) => ({ ...x, system: e.target.checked }))} />
          <span>
            Sus piezas pueden medirse en mm o en pulgadas
            <span className="block text-xs text-muted-foreground">El formulario pregunta el sistema y todas las medidas de la pieza lo respetan (como en tornillería).</span>
          </span>
        </label>
      </div>
    </Modal>
  );
}

function SubModal({ open, onClose, catId, sub }) {
  const { state, dispatch } = useDemo();
  const [f, setF] = useState({});
  const [seen, setSeen] = useState(null);
  if (open && seen !== (sub?.id ?? `new-${catId}`)) {
    setSeen(sub?.id ?? `new-${catId}`);
    setF({ name: sub?.name ?? "", shelves: shelvesText(sub?.shelves) });
  }
  if (!open && seen) setSeen(null);
  const cat = state.catalog.categories.find((c) => c.id === catId);
  const taken = cat?.subs.some((s) => s.id !== sub?.id && s.name.trim().toLowerCase() === f.name?.trim().toLowerCase());
  const save = () => {
    const shelves = parseShelves(f.shelves ?? "");
    dispatch({
      type: "catalog/saveSub",
      catId,
      sub: { id: sub?.id ?? `${catId}-${slug(f.name)}`, name: f.name.trim(), shelves: shelves.length ? shelves : undefined },
    });
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title={sub ? "Editar subcategoría" : `Nueva subcategoría · ${cat?.name ?? ""}`}
      description="Hereda los campos comunes de la categoría; los suyos se agregan después."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!f.name?.trim() || taken} onClick={save}>Guardar</button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre" hint={taken ? "Ya existe en esta categoría." : undefined}>
          <input className={modalStyles.input} value={f.name ?? ""} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder="Ej.: Poleas tensoras" />
        </ModalField>
        <ModalField label="Estantes sugeridos" hint={`Vacío: usa los de la categoría (${shelvesText(cat?.shelves) || "ninguno"}).`}>
          <input className={`${modalStyles.input} code`} value={f.shelves ?? ""} onChange={(e) => setF((x) => ({ ...x, shelves: e.target.value }))} />
        </ModalField>
      </div>
    </Modal>
  );
}

function FieldModal({ open, onClose, catId, subId, field, fields = [], system }) {
  const { dispatch } = useDemo();
  const [f, setF] = useState({});
  const [seen, setSeen] = useState(null);
  const id = field?.key ?? `new-${catId}-${subId}`;
  if (open && seen !== id) {
    setSeen(id);
    setF({
      label: field?.label ?? "",
      type: field?.type ?? "measure",
      units: Array.isArray(field?.units) ? field.units : field?.units ? [] : ["mm"],
      bySystem: field ? !Array.isArray(field.units) && field.type === "measure" : false,
      options: (field?.options ?? []).join("\n"),
      placeholder: field?.placeholder ?? "",
      req: field?.req ?? false,
      custom: "",
    });
  }
  if (!open && seen) setSeen(null);

  const toggleUnit = (u) => setF((x) => ({ ...x, units: x.units.includes(u) ? x.units.filter((y) => y !== u) : [...x.units, u] }));
  const options = String(f.options ?? "")
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean);
  const valid = f.label?.trim() && (f.type !== "measure" || f.bySystem || f.units.length) && (f.type !== "select" || options.length >= 2);

  const save = () => {
    let key = field?.key;
    if (!key) {
      const base = slug(f.label);
      key = base;
      for (let n = 2; fields.some((x) => x.key === key); n++) key = `${base}_${n}`;
    }
    const next = {
      key,
      label: f.label.trim(),
      type: f.type,
      req: f.req,
      ...(f.type === "measure" ? { units: f.bySystem ? (field && !Array.isArray(field.units) ? field.units : "system") : f.units } : {}),
      ...(f.type === "select" ? { options } : {}),
      ...(f.type === "text" && f.placeholder.trim() ? { placeholder: f.placeholder.trim() } : {}),
    };
    dispatch({ type: "catalog/setFields", catId, subId, fields: field ? fields.map((x) => (x.key === field.key ? next : x)) : [...fields, next] });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title={field ? "Editar campo" : "Agregar campo"}
      description={subId ? "Solo para esta subcategoría." : "Para todas las subcategorías de la categoría."}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!valid} onClick={save}>Guardar</button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre del campo">
          <input className={modalStyles.input} value={f.label ?? ""} onChange={(e) => setF((x) => ({ ...x, label: e.target.value }))} placeholder="Ej.: Diámetro interior" />
        </ModalField>
        <div>
          <span className={modalStyles.label}>Tipo</span>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {[
              { v: "measure", Icon: Ruler, t: "Medida", d: "Número con su unidad" },
              { v: "text", Icon: Type, t: "Texto", d: "Libre: rosca, material" },
              { v: "select", Icon: List, t: "Lista", d: "Una opción de varias" },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                aria-pressed={f.type === o.v}
                onClick={() => setF((x) => ({ ...x, type: o.v }))}
                className={`pressable rounded-xl border p-3 text-left ${f.type === o.v ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}
              >
                <o.Icon size={16} className={f.type === o.v ? "text-brand" : "text-muted-foreground"} aria-hidden="true" />
                <span className="mt-1 block text-sm font-semibold">{o.t}</span>
                <span className="block text-xs text-muted-foreground">{o.d}</span>
              </button>
            ))}
          </div>
        </div>

        {f.type === "measure" && (
          <div>
            <span className={modalStyles.label}>Unidades permitidas</span>
            {system && (
              <label className="mt-1.5 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={!!f.bySystem} onChange={(e) => setF((x) => ({ ...x, bySystem: e.target.checked }))} />
                Según el sistema de la pieza (mm o pulgadas)
              </label>
            )}
            {!f.bySystem && (
              <>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[...new Set([...KNOWN_UNITS, ...(f.units ?? [])])].map((u) => {
                    const on = f.units?.includes(u);
                    return (
                      <button
                        key={u}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleUnit(u)}
                        className={`pressable rounded-md border px-2.5 py-1 text-sm ${on ? "border-brand bg-brand text-brand-foreground" : "border-border hover:bg-muted"}`}
                      >
                        {unitLabel(u)}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  <input className={`${modalStyles.input} h-9 w-40`} value={f.custom ?? ""} onChange={(e) => setF((x) => ({ ...x, custom: e.target.value }))} placeholder="Otra unidad" aria-label="Otra unidad" />
                  <button
                    type="button"
                    className={`${modalStyles.secondary} h-9 px-3`}
                    disabled={!f.custom?.trim()}
                    onClick={() => setF((x) => ({ ...x, units: [...new Set([...x.units, x.custom.trim()])], custom: "" }))}
                  >
                    Agregar
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  La primera elegida es la que se propone. Con varias, el empleado escoge la unidad y el sistema nunca las convierte entre sí.
                </p>
              </>
            )}
          </div>
        )}
        {f.type === "select" && (
          <ModalField label="Opciones" hint="Una por línea (mínimo dos).">
            <textarea rows={4} className={modalStyles.textarea} value={f.options ?? ""} onChange={(e) => setF((x) => ({ ...x, options: e.target.value }))} />
          </ModalField>
        )}
        {f.type === "text" && (
          <ModalField label="Ejemplo para guiar" hint="Se muestra dentro del campo vacío.">
            <input className={modalStyles.input} value={f.placeholder ?? ""} onChange={(e) => setF((x) => ({ ...x, placeholder: e.target.value }))} placeholder="Ej.: NBR, FKM" />
          </ModalField>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={!!f.req} onChange={(e) => setF((x) => ({ ...x, req: e.target.checked }))} />
          <span>
            Obligatorio
            <span className="block text-xs text-muted-foreground">Sin él la pieza se puede guardar, pero como borrador.</span>
          </span>
        </label>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Pruebas de aceptación de la especificación (sección 6)
// ---------------------------------------------------------------------------
const TESTS = [
  {
    test: "Crear aceite 1 L",
    expect: "Exige tipo, viscosidad y contenido/unidad; no pide diámetro ni rosca.",
    form: { catId: "aceites", subId: "aceite-motor", name: "Aceite 10W-30 semisintético 1 L", specs: { vol: { text: "1", u: "L" } } },
  },
  {
    test: "Crear retenedora 35 × 52 × 7 mm",
    expect: "Guarda las tres dimensiones en mm y permite encontrarla por medidas.",
    form: { catId: "rodamientos", subId: "rod-retenedoras", name: "Retenedora 35×52×7", specs: { id: { text: "35", u: "mm" }, od: { text: "52", u: "mm" }, thk: { text: "7", u: "mm" } } },
    link: { to: "/app/catalogo?modo=medida", label: "Buscar por medidas" },
  },
  {
    test: "Crear tornillo en pulgadas",
    expect: "Conserva la unidad y el paso de rosca; no mezcla valores con mm.",
    form: { catId: "tornilleria", subId: "torn-tornillos", system: "in", name: 'Tornillo hexagonal 3/8"-16 × 1"' },
    link: { to: "/app/catalogo/p45", label: "Ver uno ya creado" },
  },
  {
    test: "Registrar repuesto sin OEM",
    expect: "Permite guardarlo como pendiente sin inventar una referencia.",
    form: { catId: "carroceria", subId: "carr-accesorios", name: "Tapa de válvula de llanta (juego de 4)", unit: "Juego" },
  },
  {
    test: "Asociar 3 vehículos a una pieza",
    expect: "Muestra una sola ficha y un único inventario para esa pieza.",
    link: { to: "/app/catalogo/p1", label: "Filtro de aceite con 3 vehículos" },
  },
  {
    test: "Asignar dos ubicaciones",
    expect: "Muestra existencias por ubicación y total sin duplicación.",
    link: { to: "/app/catalogo/p1", label: "Ver existencias por ubicación" },
  },
  {
    test: "Buscar alternos",
    expect: "Encuentra la ficha correcta y distingue equivalencias pendientes de confirmadas.",
    link: { to: "/app/catalogo?q=PH6607", label: "Buscar PH6607" },
  },
];

function AcceptanceTests({ onTry }) {
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Pruebas de aceptación" subtitle="Las de la especificación del catálogo. Cada una se puede comprobar aquí mismo." />
      <ol className="mt-4 divide-y divide-border">
        {TESTS.map((t, i) => (
          <li key={t.test} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-muted font-display text-sm font-bold tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{t.test}</span>
              <span className="block text-sm text-muted-foreground">{t.expect}</span>
            </span>
            <span className="flex shrink-0 flex-wrap gap-2">
              {t.form && onTry && (
                <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => onTry(t.form)}>
                  <ClipboardCheck size={15} /> Probar el alta
                </button>
              )}
              {t.link && (
                <Link to={t.link.to} className={`${modalStyles.secondary} h-9 px-3`}>
                  <ExternalLink size={15} /> {t.link.label}
                </Link>
              )}
            </span>
          </li>
        ))}
      </ol>
      <RuleNote className="mt-4">
        Crear la ficha no genera compras, ventas ni movimientos: la pieza nace con 0 unidades y entra solo con una compra
        recibida o un ajuste aprobado.
      </RuleNote>
    </Card>
  );
}
