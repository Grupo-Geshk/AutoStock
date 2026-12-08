// Factura o cotización pública: la abre el cliente desde el enlace que le llega
// por WhatsApp o correo, sin cuenta ni contraseña. Solo muestra ese documento
// (el enlace lleva un código único) y permite descargarlo en PDF.
import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Download, ShieldCheck, FileX2, Clock } from "lucide-react";
import { useDemo, useShop } from "@/store/DemoStore";
import { money, fmtDate } from "@/lib/format";
import ClientSheet from "@/components/sales/ClientSheet";
import { modalStyles } from "@/components/ui/modalStyles";
import { API_MODE } from "@/lib/api";

export default function PublicInvoice(props) {
  return API_MODE ? <ServerDocument {...props} /> : <DemoDocument {...props} />;
}

// Con servidor: el documento oficial (el mismo PDF que se descarga), sin cuenta ni contraseña
function ServerDocument({ kind = "factura" }) {
  const isQuote = kind === "cotizacion";
  const name = isQuote ? "Cotización" : "Factura";
  const { token } = useParams();
  const [params] = useSearchParams();
  const preview = params.get("previa") === "1";
  const base = `/api/public/${isQuote ? "quotes" : "invoices"}/${encodeURIComponent(token)}`;
  const q = preview ? "?preview=true" : "";
  const [doc, setDoc] = useState(undefined);

  useEffect(() => {
    let alive = true;
    fetch(base + q, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setDoc(d))
      .catch(() => alive && setDoc(null));
    return () => {
      alive = false;
    };
  }, [base, q]);

  useEffect(() => {
    if (doc) document.title = `${name} ${doc.number} · ${doc.business.tradeName}`;
  }, [doc, name]);

  if (doc === undefined)
    return (
      <main className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground" role="status">
        Abriendo la {name.toLowerCase()}…
      </main>
    );
  if (!doc)
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-4">
        <div className="max-w-sm text-center">
          <FileX2 size={36} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl font-bold">No encontramos esta {name.toLowerCase()}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Revisa que el enlace esté completo o pide al local que te lo envíe de nuevo.</p>
        </div>
      </main>
    );

  const chip = !isQuote
    ? { tone: "bg-emerald-50 text-emerald-800", text: `Pagada · ${money(doc.total)}`, Icon: ShieldCheck }
    : doc.status === "enviada"
      ? { tone: "bg-sky-50 text-sky-800", text: doc.validUntil ? `Válida hasta el ${fmtDate(doc.validUntil)}` : "Vigente", Icon: Clock }
      : doc.status === "vencida"
        ? { tone: "bg-muted text-muted-foreground", text: "Vencida: pide una nueva", Icon: Clock }
        : doc.status === "rechazada"
          ? { tone: "bg-muted text-muted-foreground", text: "Sin efecto", Icon: FileX2 }
          : { tone: "bg-emerald-50 text-emerald-800", text: doc.status === "facturada" ? "Facturada" : "Aprobada", Icon: ShieldCheck };
  const pdf = `${base}/pdf${q}`;

  return (
    <main className="flex min-h-dvh flex-col bg-background px-4 py-6 sm:py-10">
      {preview && (
        <p className="mx-auto mb-4 w-full max-w-[210mm] rounded-xl bg-signal/25 px-4 py-2.5 text-center text-sm text-signal-foreground">
          Vista previa del local: así la ve el cliente. Esta visita no se cuenta como abierta por el cliente.
        </p>
      )}
      <div className="mx-auto mb-4 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg font-bold leading-tight">{doc.business.tradeName}</p>
          <p className="text-sm text-muted-foreground">
            {name} {doc.number} · {fmtDate(doc.date)}
          </p>
          <p className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${chip.tone}`}>
            <chip.Icon size={13} aria-hidden="true" /> {chip.text}
          </p>
        </div>
        <a href={`${pdf}${q ? "&" : "?"}download=true`} download={`${name}-${doc.number}.pdf`} className={modalStyles.primary}>
          <Download size={16} /> Descargar PDF
        </a>
      </div>
      <iframe title={`${name} ${doc.number}`} src={pdf} className="mx-auto min-h-[70vh] w-full max-w-[210mm] flex-1 rounded-xl bg-white shadow-sm ring-1 ring-border" />
      {isQuote && doc.status === "enviada" && (
        <p className="mx-auto mt-4 max-w-[210mm] text-center text-sm text-muted-foreground">
          Para aprobarla responde al mensaje o llámanos{doc.business.phone ? ` al ${doc.business.phone}` : ""}.
        </p>
      )}
    </main>
  );
}

function DemoDocument({ kind = "factura" }) {
  const isQuote = kind === "cotizacion";
  const name = isQuote ? "Cotización" : "Factura";
  const { token } = useParams();
  const [params] = useSearchParams();
  const { state, dispatch, productById, clientById } = useDemo();
  const { shop, billing } = useShop();
  const sale = state.sales.find((s) => (isQuote ? s.share?.token : s.invoice?.token) === token);
  const preview = params.get("previa") === "1";
  const counted = useRef(false);

  // Se registra que el cliente lo abrió (una vez por sesión del navegador)
  useEffect(() => {
    if (!sale || preview || counted.current) return;
    counted.current = true;
    try {
      const k = `autostock-visto-${token}`;
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {
      /* sin almacenamiento: se cuenta igual */
    }
    dispatch({ type: isQuote ? "viewQuote" : "viewInvoice", token });
  }, [sale, preview, token, dispatch, isQuote]);

  useEffect(() => {
    if (!sale) return;
    document.title = `${name} ${isQuote ? sale.quoteId || sale.id : sale.invoice.number} · ${shop.tradeName}`;
    if (params.get("imprimir") === "1") {
      const t = setTimeout(() => window.print(), 500);
      return () => clearTimeout(t);
    }
  }, [sale, params]);

  if (!sale) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-4">
        <div className="max-w-sm text-center">
          <FileX2 size={36} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl font-bold">No encontramos esta {name.toLowerCase()}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Revisa que el enlace esté completo o pide al local que te lo envíe de nuevo.</p>
        </div>
      </main>
    );
  }

  const client = clientById[sale.clientId];
  const number = isQuote ? sale.quoteId || sale.id : sale.invoice.number;
  const paid = sale.payments.reduce((t, p) => t + p.amount, 0);
  // Estado que ve el cliente
  const chip = !isQuote
    ? { tone: "bg-emerald-50 text-emerald-800", text: `Pagada · ${money(paid)}`, Icon: ShieldCheck }
    : sale.status === "enviada"
      ? { tone: "bg-sky-50 text-sky-800", text: `Válida hasta el ${fmtDate(sale.validUntil)}`, Icon: Clock }
      : sale.status === "vencida"
        ? { tone: "bg-muted text-muted-foreground", text: "Vencida: pide una nueva", Icon: Clock }
        : sale.status === "rechazada"
          ? { tone: "bg-muted text-muted-foreground", text: "Sin efecto", Icon: FileX2 }
          : { tone: "bg-emerald-50 text-emerald-800", text: sale.status === "facturada" ? "Facturada" : "Aprobada", Icon: ShieldCheck };

  return (
    <main className="min-h-dvh bg-background px-4 py-6 sm:py-10 print:bg-white print:p-0">
      {preview && (
        <p className="no-print mx-auto mb-4 max-w-[210mm] rounded-xl bg-signal/25 px-4 py-2.5 text-center text-sm text-signal-foreground">
          Vista previa del local: así la ve el cliente. Esta visita no se cuenta como abierta por el cliente.
        </p>
      )}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg font-bold leading-tight">{shop.tradeName}</p>
          <p className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${chip.tone}`}>
            <chip.Icon size={13} aria-hidden="true" /> {chip.text}
          </p>
        </div>
        <button type="button" onClick={() => window.print()} className={modalStyles.primary}>
          <Download size={16} /> Descargar PDF
        </button>
      </div>
      <article aria-label={`${name} ${number}`} className="mx-auto max-w-[210mm] overflow-hidden rounded-xl shadow-sm ring-1 ring-border print:rounded-none print:shadow-none print:ring-0">
        <ClientSheet
          kind={kind}
          number={number}
          date={isQuote ? sale.sentAt || sale.date : sale.invoice.issuedAt}
          validUntil={sale.validUntil}
          client={client}
          vehicle={sale.vehicle}
          lines={sale.lines}
          productById={productById}
          discount={sale.discount}
          seller={sale.seller}
        />
      </article>
      {isQuote && sale.status === "enviada" && (
        <p className="no-print mx-auto mt-4 max-w-[210mm] text-center text-sm text-muted-foreground">
          Para aprobarla responde al mensaje o llámanos{shop.phone ? ` al ${shop.phone}` : ""}.
        </p>
      )}
      <p className="no-print mx-auto mt-2 max-w-[210mm] text-center text-xs text-muted-foreground">Documento de demostración con datos ficticios</p>
    </main>
  );
}
