import Combobox from "@/components/ui/Combobox";
import DecimalInput from "@/components/ui/DecimalInput";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Trash2, Plus, Car, AlertTriangle, Save, PackagePlus, Lock, Eye, Printer, BadgePercent, Lightbulb, Phone, IdCard } from "lucide-react";
import { kindLabel, phoneOf, docOf, missingOf } from "@/lib/clients";
import { useDemo, lineTotals, priceCheck, needsPriceApproval, PRICE_LIMIT, useShop } from "@/store/DemoStore";
import { money, ITBMS } from "@/lib/format";
import { Card, SectionTitle, CompatPill, SearchInput, RuleNote, Segmented, compatSummary, Thumb } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";
import { MarginPill, MarginLegend, marginOf, marginTone, MARGIN_LABEL } from "@/lib/margin";
import { cn } from "@/lib/utils";
import InvoiceMatrix, { useDocFormat, DocFormatSwitch } from "@/components/sales/InvoiceMatrix";
import ClientSheet from "@/components/sales/ClientSheet";

import { codeOf, keyOf, searchCodes } from "@/lib/catalog";
import { KeyLink } from "@/components/catalog/Brands";
const norm = (s) => String(s).toLowerCase().replace(/[\s\-./]/g, "");

// "Toyota Hilux 2019 · BX4521" → { make, model, year }
function parseVehicle(v) {
  const m = /^(\S+) (.+) (\d{4})/.exec(v || "");
  return m ? { make: m[1], model: m[2], year: +m[3] } : null;
}

// Estado de compatibilidad de la pieza para el vehículo elegido
function compatFor(p, veh) {
  if (!p) return "externa";
  if (!p.compat.length) return "universal";
  if (!veh) return compatSummary(p);
  const hits = p.compat.filter((c) => {
    if (c.make !== veh.make || c.model !== veh.model) return false;
    const [a, b] = c.years.split("–").map((x) => parseInt(x, 10));
    return veh.year >= a && veh.year <= (b || a);
  });
  if (!hits.length) return "sin_registro";
  return hits.find((c) => c.status === "aprobada")?.status || hits[0].status;
}

const VIEWS = [
  { value: "interna", label: "Interna (local)" },
  { value: "cliente", label: "Para el cliente" },
];

export default function QuoteEditor() {
  const { state, dispatch, productById, clientById } = useDemo();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pre = params.get("add");

  const [view, setView] = useState("interna");
  const [format, setFormat] = useDocFormat();
  const [clientId, setClientId] = useState(() => (clientById[params.get("cliente")] ? params.get("cliente") : clientById.cf ? "cf" : "c1"));
  const client = clientById[clientId];
  const [vehicle, setVehicle] = useState(client?.vehicles[0] || "");
  const [lines, setLines] = useState(() =>
    pre && productById[pre] ? [{ productId: pre, qty: 1, price: productById[pre].price, cost: productById[pre].cost }] : [],
  );
  const [q, setQ] = useState("");
  const [externalOpen, setExternalOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [discount, setDiscount] = useState({ mode: "pct", value: "", reason: "" });

  const { can, user } = useRole();
  const disc = can.discount && +discount.value > 0 ? { mode: discount.mode, value: +discount.value, reason: discount.reason, by: user } : null;
  const veh = parseVehicle(vehicle);
  const t = lineTotals(lines, disc);
  const costTotal = lines.reduce((a, l) => a + l.qty * l.cost, 0);
  const internal = can.costs && view === "interna";

  const matches = useMemo(() => {
    const k = norm(q);
    if (k.length < 2) return [];
    return state.products.filter((p) => norm([p.name, p.brand, ...searchCodes(p)].join(" ")).includes(k)).slice(0, 6);
  }, [q, state.products]);

  const add = (p) => {
    setLines((ls) =>
      ls.some((l) => l.productId === p.id)
        ? ls.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l))
        : [...ls, { productId: p.id, qty: 1, price: p.price, cost: p.cost }],
    );
    setQ("");
  };
  const update = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const lossLines = lines.filter((l) => marginOf(l.price, l.cost) < 0).length;
  const outOfLimit = needsPriceApproval(lines, productById).length;
  // Administración autoriza al guardar; cualquier otro rol la envía a Aprobaciones
  const needsApproval = outOfLimit > 0 && !can.approve;

  const warnings = lines.filter((l) => ["pendiente", "insuficiente", "incompatible", "sin_registro", "suspendida"].includes(compatFor(productById[l.productId], veh))).length;

  const save = () => {
    if (vehicle && client && !client.vehicles.includes(vehicle)) dispatch({ type: "addClientVehicle", clientId, vehicle });
    const quote = { clientId, vehicle, lines, seller: user, discount: disc };
    if (outOfLimit && can.approve) Object.assign(quote, { authorizedBy: user, note: `Precio fuera de límite autorizado por ${user} al cotizar.` });
    dispatch({ type: "saveQuote", quote, needsApproval });
    navigate(`/app/ventas?estado=${needsApproval ? "precio_por_autorizar" : "borrador"}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/ventas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand">
          <ArrowLeft size={15} /> Ventas y cotizaciones
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <DocFormatSwitch value={format} onChange={setFormat} />
          {can.costs && <Segmented value={view} onChange={setView} options={VIEWS} />}
        </div>
      </div>

      {internal ? (
        <RuleNote>
          <Lock size={13} className="-mt-0.5 mr-1 inline" />
          Vista interna: solo la ve el personal del local. Muestra lo que cuesta cada pieza al comprarla y cuánto se gana al venderla.
        </RuleNote>
      ) : (
        <RuleNote>
          <Eye size={13} className="-mt-0.5 mr-1 inline" />
          {can.costs
            ? "Así la ve el cliente: solo precios de venta. Costos y ganancia no aparecen en su documento."
            : "Tu rol cotiza con precios de venta. Los costos y la ganancia solo los ven los Administradores."}
        </RuleNote>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Cliente y vehículo" subtitle="La compatibilidad de cada pieza se revisa contra este vehículo" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <ClientPicker
                clients={state.clients}
                taller={state.autoclientClients || []}
                client={client}
                onPick={(c) => {
                  setClientId(c.id);
                  setVehicle(c.vehicles[0] || "");
                }}
                onImport={(ac) => {
                  // Cliente del Taller que aún no compraba repuestos: se trae de AutoClient
                  const id = `c${Math.max(0, ...state.clients.map((c) => parseInt(c.id.slice(1), 10) || 0)) + 1}`;
                  dispatch({ type: "importClient", acId: ac.acId, id });
                  setClientId(id);
                  setVehicle(ac.vehicles[0] || "");
                }}
                onCreate={(name) => {
                  // Cliente nuevo: se registra con el nombre y se completa luego en su página
                  const id = `c${Math.max(0, ...state.clients.map((c) => parseInt(c.id.slice(1), 10) || 0)) + 1}`;
                  dispatch({ type: "addClient", client: { id, name, pending: true } });
                  setClientId(id);
                  setVehicle("");
                }}
              />
              <div>
                <Combobox
                  label="Vehículo"
                  placeholder="Marca modelo año · placa"
                  items={[{ value: "", label: "Sin vehículo (venta general)" }, ...(client?.vehicles ?? []).map((v) => ({ value: v, label: v }))]}
                  value={vehicle}
                  onChange={setVehicle}
                  onCreate={setVehicle}
                  createLabel={(t) => `Usar «${t}»`}
                  createHint="Vehículo nuevo: se guarda en el cliente al guardar la cotización"
                />
                {vehicle && client && !client.vehicles.includes(vehicle) && (
                  <p className="mt-1 text-xs text-muted-foreground">Vehículo nuevo para {client.name}: se agrega a su perfil al guardar.</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <SectionTitle title="Piezas" subtitle="Busca en el inventario o agrega una pieza externa" />
              <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setExternalOpen(true)}>
                <PackagePlus size={15} /> Pieza externa
              </button>
            </div>
            <div className="relative mt-4">
              <SearchInput value={q} onChange={setQ} placeholder="Ej.: 04465-0K290, pastillas, PH4967" />
              {matches.length > 0 && (
                <ul className="animate-pop absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-popover shadow-xl" style={{ transformOrigin: "top center" }}>
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button onClick={() => add(p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name} · {p.brand}</span>
                          <span className="text-xs text-muted-foreground">Llave <span className="code">{keyOf(p)}</span> · <span className="code">{codeOf(p)}</span></span>
                        </span>
                        <CompatPill status={compatFor(p, veh) === "sin_registro" ? "insuficiente" : compatFor(p, veh)} short />
                        {internal && <span className="hidden w-20 text-right text-xs text-muted-foreground tabular-nums sm:inline">Costo {money(p.cost)}</span>}
                        <span className="w-20 text-right text-sm font-semibold tabular-nums">{money(p.price)}</span>
                        <Plus size={16} className="text-brand" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {lines.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Aún no hay piezas en la cotización.</p>
            ) : (
              format === "matriz" ? (
                <div className="mt-5 space-y-3">
                  <InvoiceMatrix
                    title={internal ? "Cotización · uso interno" : "Cotización"}
                    lines={lines}
                    productById={productById}
                    discount={disc}
                    internal={internal}
                    minRows={6}
                    tone="cotizacion"
                    linkKeys
                    warn={(l) => {
                      const st = compatFor(productById[l.productId], veh);
                      return ["pendiente", "insuficiente", "incompatible", "sin_registro", "suspendida"].includes(st) ? "Compatibilidad sin confirmar para este vehículo" : null;
                    }}
                    edit={{
                      qty: (l, i) => (
                        <input
                          type="number"
                          min={1}
                          aria-label={`Cantidad de ${productById[l.productId]?.name || l.name}`}
                          className="h-8 w-14 rounded border border-ink/20 bg-white/80 px-1.5 text-right font-bold tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
                          value={l.qty}
                          onChange={(e) => update(i, { qty: Math.max(1, +e.target.value) })}
                        />
                      ),
                      price: (l, i) =>
                        can.price ? (
                          <input
                            inputMode="decimal"
                            aria-label={`Precio de ${productById[l.productId]?.name || l.name}`}
                            className={cn(
                              "h-8 w-20 rounded border bg-white/80 px-1.5 text-right font-bold tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25",
                              priceCheck(l, productById[l.productId]).kind === "limite" || l.price < l.cost ? "border-destructive/60 text-destructive" : "border-ink/20",
                            )}
                            value={l.price}
                            onChange={(e) => update(i, { price: +e.target.value || 0 })}
                          />
                        ) : (
                          l.price.toFixed(2)
                        ),
                      remove: (i) => setLines((ls) => ls.filter((_, j) => j !== i)),
                    }}
                  />
                  {lines.map((l, i) => {
                    const pc = priceCheck(l, productById[l.productId]);
                    return pc.kind ? (
                      <div key={i}>
                        <p className="mb-1 text-xs font-semibold">{productById[l.productId]?.name || l.name}</p>
                        <PriceNote check={pc} approver={can.approve} />
                      </div>
                    ) : null;
                  })}
                  <Related products={state.products} lines={lines} veh={veh} onAdd={add} />
                </div>
              ) : (
              <>
                <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
                  {lines.map((l, i) => (
                    <QuoteLine
                      key={l.productId || l.key}
                      line={l}
                      product={productById[l.productId]}
                      status={compatFor(productById[l.productId], veh)}
                      internal={internal}
                      canPrice={can.price}
                      approver={can.approve}
                      onChange={(patch) => update(i, patch)}
                      onRemove={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                    />
                  ))}
                </ul>
                {internal && <MarginLegend className="mt-3 px-1" />}
                <Related products={state.products} lines={lines} veh={veh} onAdd={add} />
              </>
              )
            )}
          </Card>
        </div>

        {/* Resumen */}
        <div className="h-fit space-y-4 lg:sticky lg:top-24">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Resumen" subtitle={internal ? "Con costos (uso interno)" : "Lo que paga el cliente"} />
            <dl className="mt-4 space-y-2 text-sm">
              {internal && (
                <>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Costo de las piezas</dt><dd className="tabular-nums">{money(costTotal)}</dd></div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Ganancia estimada</dt>
                    <dd>{lines.length ? <MarginPill price={t.subtotal} cost={costTotal} /> : <span className="tabular-nums">{money(0)}</span>}</dd>
                  </div>
                  <div className="border-t border-border" />
                </>
              )}
              {t.discount > 0 && (
                <div className="flex justify-between"><dt className="text-muted-foreground">Descuento especial</dt><dd className="tabular-nums">− {money(t.discount)}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{money(t.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">ITBMS 7 %</dt><dd className="tabular-nums">{money(t.tax)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <dt className="font-semibold">Total</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{money(t.total)}</dd>
              </div>
            </dl>
            <button className={`${modalStyles.primary} mt-5 h-11 w-full`} disabled={!lines.length || (disc && !discount.reason.trim())} onClick={save}>
              <Save size={16} /> {needsApproval ? "Enviar a autorización" : "Guardar cotización"}
            </button>
            <button className={`${modalStyles.secondary} mt-2 h-10 w-full`} disabled={!lines.length} onClick={() => setPreview(true)}>
              <Printer size={16} /> Documento para el cliente
            </button>
            <p className="mt-3 text-xs text-muted-foreground">El cobro se registra al abrir la cotización desde Ventas. Sin pago confirmado no se entrega.</p>
          </Card>
          {can.discount && lines.length > 0 && <SpecialDiscount value={discount} onChange={setDiscount} amount={t.discount} />}
          {internal && lossLines > 0 && (
            <RuleNote tone="amber">
              {lossLines} pieza{lossLines > 1 ? "s" : ""} con precio por debajo del costo: se vendería con pérdida y requiere autorización
              excepcional de Administración.
            </RuleNote>
          )}
          {outOfLimit > 0 && (
            <RuleNote tone="amber">
              {needsApproval
                ? `${outOfLimit} precio${outOfLimit > 1 ? "s" : ""} fuera del límite o bajo costo: al guardar, la cotización va a Aprobaciones y no se puede cobrar hasta que Administración la autorice.`
                : `${outOfLimit} precio${outOfLimit > 1 ? "s" : ""} fuera del límite o bajo costo. Como Administración, lo autorizas al guardar y queda registrado a tu nombre.`}
            </RuleNote>
          )}
          {warnings > 0 && (
            <RuleNote tone="amber">
              {warnings} pieza{warnings > 1 ? "s" : ""} sin compatibilidad confirmada{vehicle ? ` para ${vehicle.split(" · ")[0]}` : ""}. La cotización lo muestra al cliente.
            </RuleNote>
          )}
        </div>
      </div>

      <ExternalPartModal
        open={externalOpen}
        suppliers={state.suppliers}
        onClose={() => setExternalOpen(false)}
        onAdd={(l) => {
          setLines((ls) => [...ls, l]);
          setExternalOpen(false);
        }}
      />
      <ClientDocument open={preview} onClose={() => setPreview(false)} client={client} vehicle={vehicle} lines={lines} productById={productById} discount={disc} seller={user} />
    </div>
  );
}

function QuoteLine({ line: l, product: p, status: st, internal, canPrice, approver, onChange, onRemove }) {
  const shortStock = p && l.qty > p.stock.A - Math.min(p.reserved, p.stock.A);
  const tone = marginTone(marginOf(l.price, l.cost));
  const pc = priceCheck(l, p);
  return (
    <li className="space-y-3 px-4 py-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-foreground">{p?.name || l.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {p ? (
              <>
                <KeyLink p={p} /> · {p.brand}
                {st === "sin_registro" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/5 px-2 py-0.5 font-medium text-destructive ring-1 ring-inset ring-destructive/30">
                    <Car size={12} /> Sin compatibilidad registrada para este vehículo
                  </span>
                ) : (
                  <CompatPill status={st} short />
                )}
              </>
            ) : (
              <>
                {l.ref && <span className="code">{l.ref}</span>}
                <span className="inline-flex items-center gap-1 rounded-full bg-signal/15 px-2 py-0.5 font-medium text-foreground ring-1 ring-inset ring-signal/40">
                  <PackagePlus size={12} /> Pieza externa
                </span>
                {internal && l.supplier && <span>{l.supplier}</span>}
              </>
            )}
          </div>
        </div>
        <button className="pressable -mr-2 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive" onClick={onRemove} aria-label="Quitar">
          <Trash2 size={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <NumField label="Cant." className="w-16">
          <input type="number" min={1} className={cn(modalStyles.input, "h-10 text-center")} value={l.qty} onChange={(e) => onChange({ qty: Math.max(1, +e.target.value) })} />
        </NumField>
        {internal && (
          <NumField label="Costo unit." className="w-24">
            <DecimalInput aria-label="Costo unitario" className={cn(modalStyles.input, "h-10 text-right")} value={l.cost} onChange={(n) => onChange({ cost: n })} />
          </NumField>
        )}
        <NumField label="Precio venta" className="w-24">
          <DecimalInput
            aria-label="Precio de venta"
            readOnly={!canPrice}
            title={canPrice ? undefined : "Tu rol vende con el precio general"}
            className={cn(
              modalStyles.input,
              "h-10 text-right",
              !canPrice && "bg-muted text-muted-foreground",
              internal && tone === "red" && "border-destructive/60 text-destructive",
            )}
            value={l.price}
            onChange={(n) => onChange({ price: n })}
          />
        </NumField>
        {internal && (
          <span className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Margen</span>
            <MarginPill price={l.price} cost={l.cost} qty={l.qty} className="min-w-[5.5rem]" />
          </span>
        )}
        <span className="ml-auto flex flex-col items-end gap-1">
          <span className="text-xs font-medium text-muted-foreground">Total</span>
          <span className="flex h-10 items-center font-semibold tabular-nums">{money(l.qty * l.price)}</span>
        </span>
      </div>
      {pc.kind && <PriceNote check={pc} approver={approver} />}
      {shortStock && (
        <p className="text-xs text-amber-700">
          <AlertTriangle size={12} className="-mt-0.5 mr-1 inline" />
          En mostrador hay {Math.max(0, p.stock.A - p.reserved)}. Para el resto se puede abrir un pedido especial.
        </p>
      )}
    </li>
  );
}

// Aviso por línea: ajuste permitido, fuera de límite o bajo costo
function PriceNote({ check: c, approver }) {
  const pct = `${c.diff > 0 ? "+" : "−"}${(c.pct * 100).toFixed(1)} %`;
  const diff = `${c.diff > 0 ? "+" : "−"}${money(Math.abs(c.diff))}`;
  if (c.kind === "ajuste")
    return (
      <p className="text-xs text-muted-foreground">
        Precio general {money(c.base)} · cambio {diff} ({pct}), dentro del límite ({PRICE_LIMIT.pct * 100} % y {money(PRICE_LIMIT.amount)}).
      </p>
    );
  const who = approver ? "Lo autorizas tú como Administración." : "Requiere autorización de Administración.";
  return (
    <p className={`text-xs font-medium ${c.kind === "bajo_costo" ? "text-destructive" : "text-amber-700"}`}>
      <AlertTriangle size={12} className="-mt-0.5 mr-1 inline" aria-hidden="true" />
      {c.kind === "bajo_costo"
        ? "Precio bajo el costo: venta con pérdida, solo con autorización excepcional. "
        : `Precio general ${money(c.base)} · cambio ${diff} (${pct}): supera el límite de ${PRICE_LIMIT.pct * 100} % y ${money(PRICE_LIMIT.amount)}. `}
      {who}
    </p>
  );
}

// Descuento especial: solo un Administrador, en % o monto fijo, con motivo
function SpecialDiscount({ value: v, onChange, amount }) {
  const set = (patch) => onChange({ ...v, ...patch });
  return (
    <Card className="p-5">
      <SectionTitle title="Descuento especial" subtitle="Solo un Administrador, para un cliente en particular" />
      <div className="mt-4 flex items-end gap-2">
        <Segmented
          value={v.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "pct", label: "%" },
            { value: "monto", label: "B/." },
          ]}
        />
        <label className="flex-1">
          <span className="sr-only">{v.mode === "pct" ? "Porcentaje de descuento" : "Monto de descuento"}</span>
          <input
            inputMode="decimal"
            className={cn(modalStyles.input, "h-10 text-right")}
            value={v.value}
            onChange={(e) => set({ value: e.target.value.replace(/[^\d.]/g, "") })}
            placeholder={v.mode === "pct" ? "Ej.: 10" : "Ej.: 15.00"}
          />
        </label>
      </div>
      <ModalField label="Motivo" className="mt-3">
        <input className={modalStyles.input} value={v.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="Ej.: cliente frecuente del Taller" />
      </ModalField>
      {amount > 0 && (
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <BadgePercent size={13} aria-hidden="true" /> Baja {money(amount)} antes de ITBMS.{!v.reason.trim() && " Escribe el motivo para guardar."}
        </p>
      )}
    </Card>
  );
}

// Cliente: se busca por nombre, cédula, RUC o teléfono. Si no está registrado,
// se escribe el nombre y se crea en el momento (se completa luego en Clientes).
function ClientPicker({ clients, taller, client, onPick, onCreate, onImport }) {
  const items = [
    ...clients.map((c) => ({ value: c.id, label: c.name, sub: [kindLabel(c), c.doc, phoneOf(c)].filter(Boolean).join(" · ") || "Cliente nuevo: faltan datos", keywords: [c.doc, ...(c.phones || []), ...(c.vehicles || [])] })),
    // Clientes del Taller (AutoClient) que todavía no están aquí: se traen al elegirlos
    ...taller.map((c) => ({ value: `ac:${c.acId}`, label: c.name, sub: `En AutoClient (Taller) · ${c.phone} · se copia al elegirlo`, keywords: [c.phone, c.email, ...c.vehicles] })),
  ];
  return (
    <div>
      <Combobox
        label="Cliente"
        placeholder="Nombre, cédula, RUC o teléfono"
        items={items}
        value={client?.id ?? ""}
        onChange={(id) => {
          if (!id) return;
          if (id.startsWith("ac:")) return onImport(taller.find((c) => `ac:${c.acId}` === id));
          onPick(clients.find((c) => c.id === id));
        }}
        onCreate={onCreate}
        createLabel={(t) => `Crear cliente «${t}»`}
        createOnBlur={false}
        createHint="Se registra con este nombre; los demás datos se completan después"
      />
      {client && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {docOf(client) && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <IdCard size={13} aria-hidden="true" /> {docOf(client)}
            </span>
          )}
          {phoneOf(client) && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Phone size={13} aria-hidden="true" /> {phoneOf(client)}
            </span>
          )}
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground/80">{kindLabel(client)}</span>
          {client.terms?.mode === "credito" && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700">Crédito {client.terms.days} días</span>}
          {!client.generic && (
            <Link to={`/app/clientes/${client.id}`} className="text-xs font-medium text-brand hover:underline">
              {client.pending || missingOf(client).length ? "Completar datos" : "Ver cliente"}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

// Sugerencias para el mismo vehículo, de otras categorías. Nunca se agregan solas.
function Related({ products, lines, veh, onAdd }) {
  if (!veh) return null;
  const inLines = new Set(lines.map((l) => l.productId));
  const cats = new Set(products.filter((p) => inLines.has(p.id)).map((p) => p.category));
  const list = products
    .filter((p) => !inLines.has(p.id) && !cats.has(p.category) && p.compat.some((c) => c.make === veh.make && c.model === veh.model && c.status === "aprobada"))
    .sort((a, b) => b.sold30 - a.sold30)
    .slice(0, 3);
  if (!list.length) return null;
  return (
    <div className="mt-5 rounded-xl border border-dashed border-border p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Lightbulb size={15} className="text-amber-600" aria-hidden="true" /> Suele llevarse con esto ({veh.make} {veh.model})
      </p>
      <p className="text-xs text-muted-foreground">Sugerencias para ofrecer al cliente; no se agregan solas.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onAdd(p)} className="flex w-full items-center gap-2 rounded-lg border border-border p-2 text-left hover:border-brand/40 hover:bg-muted/50">
              <Thumb product={p} className="h-10 w-10" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{money(p.price)} · Agregar</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NumField({ label, className, children }) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

// Pieza que no está en inventario: se compra afuera para este cliente
function ExternalPartModal({ open, onClose, onAdd, suppliers }) {
  const [f, setF] = useState({ name: "", ref: "", supplier: suppliers[0]?.name || "", cost: "", price: "" });
  const cost = +f.cost || 0;
  const price = f.price === "" ? +(cost * 1.35).toFixed(2) : +f.price || 0;
  const m = marginOf(price, cost);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Agregar pieza externa"
      description="Una pieza que no tenemos en inventario y se consigue con un proveedor para esta venta."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!f.name || !cost}
            onClick={() => {
              onAdd({ productId: null, key: `ext-${Date.now()}`, external: true, name: f.name, ref: f.ref, supplier: f.supplier, qty: 1, cost, price });
              setF({ name: "", ref: "", supplier: suppliers[0]?.name || "", cost: "", price: "" });
            }}
          >
            <Plus size={16} /> Agregar
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Descripción" hint="La ve el cliente: sin número de parte ni proveedor" className="sm:col-span-2">
          <input className={modalStyles.input} value={f.name} onChange={set("name")} placeholder="Ej.: Tensor cadena Tucson 2014" />
        </ModalField>
        <ModalField label="Código / referencia" hint="Solo uso interno">
          <input className={cn(modalStyles.input, "code")} value={f.ref} onChange={set("ref")} placeholder="Ej.: 24410-2G000" />
        </ModalField>
        <Combobox
          label="Proveedor"
          placeholder="Escribe el proveedor…"
          items={suppliers.map((s) => ({ value: s.name, label: s.name }))}
          value={f.supplier}
          onChange={(v) => setF((x) => ({ ...x, supplier: v }))}
          onCreate={(v) => setF((x) => ({ ...x, supplier: v }))}
          createHint="Proveedor que no está en la lista"
        />
        <ModalField label="Costo con el proveedor (B/.)">
          <DecimalInput className={cn(modalStyles.input, "text-right")} value={f.cost} onChange={(n) => setF((x) => ({ ...x, cost: n || "" }))} placeholder="0.00" />
        </ModalField>
        <ModalField label="Precio de venta (B/.)">
          <DecimalInput className={cn(modalStyles.input, "text-right")} value={f.price} onChange={(n) => setF((x) => ({ ...x, price: n || "" }))} placeholder={cost ? price.toFixed(2) : "0.00"} />
        </ModalField>
      </div>
      {cost > 0 && (
        <div className="mt-4 flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3">
          <span className="text-sm text-muted-foreground">{MARGIN_LABEL[marginTone(m)]}</span>
          <MarginPill price={price} cost={cost} />
        </div>
      )}
      {f.price === "" && cost > 0 && <p className="mt-2 text-xs text-muted-foreground">Precio sugerido: costo + 35 %. Puedes cambiarlo.</p>}
    </Modal>
  );
}

// Documento para el cliente, con el formato de AutoClient: sin costos ni márgenes
export function ClientDocument({ open, onClose, client, vehicle, lines, productById, docId = "Borrador", discount, title = "Cotización", seller, date, validUntil }) {
  const { billing } = useShop();
  const isQuote = title === "Cotización";
  const until = validUntil || new Date(Date.now() + (billing.quoteDays || 7) * 864e5).toISOString();
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Documento para el cliente"
      description="Así lo recibe el cliente. No incluye costos ni márgenes, y los códigos son solo la llave."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cerrar</button>
          <button className={modalStyles.primary} onClick={() => window.print()}>
            <Printer size={16} /> Imprimir
          </button>
        </>
      }
    >
      <div className="overflow-hidden rounded-xl ring-1 ring-border">
        <ClientSheet kind={isQuote ? "cotizacion" : "factura"} number={docId} date={date} validUntil={until} client={client} vehicle={vehicle} lines={lines} productById={productById} discount={discount} seller={seller} />
      </div>
    </Modal>
  );
}
