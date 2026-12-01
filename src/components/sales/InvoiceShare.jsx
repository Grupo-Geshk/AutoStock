// Enviar al cliente la cotización o la factura: el PDF adjunto y el enlace a
// su página pública, por WhatsApp o correo. Cada envío y cada vez que el
// cliente la abre queda registrado en el documento.
//
// Enviar una cotización en Borrador genera su enlace y la pasa a Enviada.
import { useState } from "react";
import { MessageCircle, Mail, Link2, Copy, Check, ExternalLink, Download, Send, Eye, FileText } from "lucide-react";
import { useDemo, invoiceUrl, useShop } from "@/store/DemoStore";
import { money, fmtDateTime } from "@/lib/format";
import { quoteUrl, QUOTE_RULES } from "@/lib/quotes";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { Segmented } from "@/components/ui/kit";
import { useRole } from "@/lib/role";

const CHANNELS = {
  whatsapp: { label: "WhatsApp", Icon: MessageCircle },
  correo: { label: "Correo", Icon: Mail },
};

// Lo que cambia entre cotización y factura
function docOf(kind, sale) {
  if (kind === "cotizacion") {
    const share = sale.share;
    return {
      name: "Cotización",
      number: sale.id,
      share,
      path: share && `/cotizacion/${share.token}`,
      url: share && quoteUrl(share.token),
    };
  }
  const inv = sale.invoice;
  return { name: "Factura", number: inv?.number, share: inv, path: inv && `/factura/${inv.token}`, url: inv && invoiceUrl(inv.token) };
}

export default function InvoiceShare({ sale, client, total, kind = "factura" }) {
  const d = docOf(kind, sale);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const isQuote = kind === "cotizacion";
  if (!isQuote && !d.share) return null;
  if (isQuote && sale.status === "precio_por_autorizar") return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(d.url);
    } catch {
      /* sin portapapeles: el enlace sigue visible para copiarlo a mano */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const sends = d.share?.sends || [];
  const views = d.share?.views || [];

  return (
    <section aria-labelledby="doc-cliente" className="overflow-hidden rounded-xl border border-border">
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-muted text-brand">
          <FileText size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="doc-cliente" className="text-sm font-semibold">
            {d.name} <span className="code">{d.number}</span> para el cliente
          </h3>
          <p className="text-xs text-muted-foreground">
            {!d.share
              ? `Al enviarla se crea el enlace para verla o descargarla y pasa a Enviada, con precio fijo ${QUOTE_RULES.validDays} días.`
              : `${sends.length ? `Enviada ${sends.length} ${sends.length === 1 ? "vez" : "veces"}` : "Todavía no se envía al cliente"} · ${views.length ? `el cliente la abrió ${views.length} ${views.length === 1 ? "vez" : "veces"}` : "sin abrir"}`}
          </p>
        </div>
        {/* En Borrador el envío está en el pie de la cotización */}
        {d.share && (
          <button type="button" className={`${modalStyles.primary} h-9 px-3`} onClick={() => setSending(true)}>
            <Send size={15} /> {sends.length ? "Enviar de nuevo" : "Enviar al cliente"}
          </button>
        )}
      </div>

      {d.share && (
        <div className="space-y-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Link2 size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            <input readOnly value={d.url} aria-label={`Enlace público de la ${d.name.toLowerCase()}`} onFocus={(e) => e.target.select()} className="code h-9 min-w-0 flex-1 rounded-lg border border-border bg-muted/40 px-2.5 text-xs text-foreground" />
            <button type="button" onClick={copy} className={`${modalStyles.secondary} h-9 px-3`} aria-live="polite">
              {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`${d.path}?previa=1`} target="_blank" rel="noreferrer" className={`${modalStyles.secondary} h-9 px-3`}>
              <ExternalLink size={15} /> Ver como el cliente
            </a>
            <a href={`${d.path}?previa=1&imprimir=1`} target="_blank" rel="noreferrer" className={`${modalStyles.secondary} h-9 px-3`}>
              <Download size={15} /> Descargar PDF
            </a>
          </div>
          <p className="text-xs text-muted-foreground">El enlace abre solo esta {d.name.toLowerCase()}, sin cuenta ni contraseña.</p>

          {(sends.length > 0 || views.length > 0) && (
            <ol className="space-y-1.5 border-t border-border pt-3 text-xs" aria-label={`Historial de la ${d.name.toLowerCase()}`}>
              {[
                ...sends.map((s) => ({ at: s.at, Icon: CHANNELS[s.channel]?.Icon || Send, text: `${s.by} la envió por ${CHANNELS[s.channel]?.label || s.channel} a ${s.to} (PDF + enlace)` })),
                ...views.map((at) => ({ at, Icon: Eye, text: `El cliente abrió la ${d.name.toLowerCase()}` })),
              ]
                .sort((a, b) => (a.at < b.at ? 1 : -1))
                .map((e, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <e.Icon size={13} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{e.text}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{fmtDateTime(e.at)}</span>
                  </li>
                ))}
            </ol>
          )}
        </div>
      )}

      <SendDocModal kind={kind} open={sending} onClose={() => setSending(false)} sale={sale} client={client} total={total} />
    </section>
  );
}

export function SendDocModal({ kind = "factura", open, onClose, sale, client, total }) {
  const { shop } = useShop();
  const { dispatch } = useDemo();
  const { user } = useRole();
  const [channel, setChannel] = useState(client?.phones?.[0] ? "whatsapp" : "correo");
  const [to, setTo] = useState({ whatsapp: client?.phones?.[0] || "", correo: client?.email || "" });
  if (!sale) return null;
  const isQuote = kind === "cotizacion";
  const d = docOf(kind, sale);
  const first = client?.name?.split(" ")[0] || "";
  // En la demo el enlace de una cotización nueva se crea al enviar; se muestra con un código de ejemplo
  const url = d.url || `${window.location.origin}/cotizacion/…`;
  const message = isQuote
    ? `Hola ${first}, le enviamos la cotización ${sale.id} de ${shop.tradeName} por ${money(total)}. Precio válido por ${QUOTE_RULES.validDays} días. Puede verla o descargarla aquí: ${url}`
    : `Hola ${first}, gracias por su compra en ${shop.tradeName}. Le enviamos su factura ${d.number} por ${money(total)}. Puede verla aquí: ${url}`;
  const value = to[channel];
  const firstSend = isQuote && sale.status === "borrador";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Enviar ${d.name.toLowerCase()} al cliente`}
      description={firstSend ? `Se crea el enlace para verla o descargarla y la cotización pasa a Enviada, con precio fijo ${QUOTE_RULES.validDays} días.` : "Se envía el PDF adjunto y el enlace para verla en línea."}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button
            className={modalStyles.primary}
            disabled={value.trim().length < 6}
            onClick={() => {
              dispatch({ type: isQuote ? "sendQuote" : "sendInvoice", saleId: sale.id, channel, to: value.trim(), by: user });
              onClose();
            }}
          >
            <Send size={16} /> Enviar por {CHANNELS[channel].label}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented value={channel} onChange={setChannel} options={Object.entries(CHANNELS).map(([k, c]) => ({ value: k, label: c.label }))} />
        <ModalField label={channel === "whatsapp" ? "Número de WhatsApp" : "Correo del cliente"}>
          <input className={modalStyles.input} type={channel === "correo" ? "email" : "tel"} value={value} onChange={(e) => setTo((x) => ({ ...x, [channel]: e.target.value }))} />
        </ModalField>
        <div>
          <p className={modalStyles.label}>Lo que recibe el cliente</p>
          <div className="mt-1.5 space-y-2 rounded-xl border border-border bg-muted/40 p-3.5 text-sm">
            <p className="leading-relaxed">{message}</p>
            <p className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium">
              <FileText size={14} className="text-destructive" aria-hidden="true" /> {d.name}-{d.number}.pdf
            </p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">En la demo el envío se registra pero no sale ningún mensaje real.</p>
      </div>
    </Modal>
  );
}
