import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { DemoStoreProvider } from "@/store/DemoStore";
import { ApiStoreProvider } from "@/store/ApiStore";
import { API_MODE } from "@/lib/api";
import AppLayout from "@/components/layout/AppLayout";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import PartSearch, { ExternalDetail } from "@/pages/PartSearch";
import { FEATURES } from "@/lib/features";
import Catalog from "@/pages/Catalog";
import ProductDetail from "@/pages/ProductDetail";
import CatalogSettings from "@/pages/CatalogSettings";
import UnitDetail from "@/pages/UnitDetail";
import GroupDetail from "@/pages/GroupDetail";
import Profile from "@/pages/Profile";
import Inventory from "@/pages/Inventory";
import Sales from "@/pages/Sales";
import QuoteEditor from "@/pages/QuoteEditor";
import Clients from "@/pages/Clients";
import ClientDetail from "@/pages/ClientDetail";
import ClientForm from "@/pages/ClientForm";
import Purchases from "@/pages/Purchases";
import PurchaseEditor from "@/pages/PurchaseEditor";
import History from "@/pages/History";
import Suppliers from "@/pages/Suppliers";
import CashExpenses from "@/pages/CashExpenses";
import Approvals from "@/pages/Approvals";
import Workshop from "@/pages/Workshop";
import Returns from "@/pages/Returns";
import Home from "@/pages/Home";
import PublicInvoice from "@/pages/PublicInvoice";
import Support from "@/pages/Support";
import Control from "@/pages/Control";
import { RoleProvider, RoleHome, RequireSession } from "@/lib/role";
import SetPassword from "@/pages/SetPassword";

// Con servidor, los datos se cargan después de entrar (necesitan la sesión); en la demo, la
// persona activa sale de los datos de la demo
function Providers({ children }) {
  return API_MODE ? (
    <RoleProvider>
      <ApiStoreProvider>{children}</ApiStoreProvider>
    </RoleProvider>
  ) : (
    <DemoStoreProvider>
      <RoleProvider>{children}</RoleProvider>
    </DemoStoreProvider>
  );
}

export default function App() {
  return (
    <Providers>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/soporte" element={API_MODE ? <Navigate to="/control" replace /> : <Support />} />
          <Route path="/control" element={API_MODE ? <Control /> : <Support />} />
          <Route path="/clave" element={<SetPassword />} />
          <Route path="/factura/:token" element={<PublicInvoice />} />
          <Route path="/cotizacion/:token" element={<PublicInvoice kind="cotizacion" />} />
          <Route path="/app" element={<RequireSession><AppLayout /></RequireSession>}>
            <Route index element={<RoleHome />} />
            <Route path="inicio" element={<Home />} />
            <Route path="panel" element={<Dashboard />} />
            {/* Consulta externa: deshabilitada (lib/features); sus enlaces llevan al catálogo */}
            <Route path="busqueda" element={FEATURES.consultaExterna ? <PartSearch /> : <Navigate to="/app/catalogo" replace />} />
            <Route path="busqueda/:id" element={FEATURES.consultaExterna ? <ExternalDetail /> : <Navigate to="/app/catalogo" replace />} />
            <Route path="catalogo" element={<Catalog />} />
            <Route path="catalogo/categorias" element={<CatalogSettings />} />
            <Route path="catalogo/:id" element={<ProductDetail />} />
            <Route path="unidad/:uid" element={<UnitDetail />} />
            <Route path="grupo/:lotId" element={<GroupDetail />} />
            <Route path="perfil" element={<Profile />} />
            <Route path="inventario" element={<Inventory />} />
            <Route path="ventas" element={<Sales />} />
            <Route path="ventas/nueva" element={<QuoteEditor />} />
            <Route path="clientes" element={<Clients />} />
            <Route path="clientes/nuevo" element={<ClientForm />} />
            <Route path="clientes/:id" element={<ClientDetail />} />
            <Route path="clientes/:id/editar" element={<ClientForm />} />
            <Route path="compras" element={<Purchases />} />
            <Route path="compras/nueva" element={<PurchaseEditor />} />
            <Route path="proveedores" element={<Suppliers />} />
            <Route path="caja" element={<CashExpenses />} />
            <Route path="aprobaciones" element={<Approvals />} />
            <Route path="historial" element={<History />} />
            <Route path="taller" element={<Workshop />} />
            <Route path="devoluciones" element={<Returns />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </Providers>
  );
}
