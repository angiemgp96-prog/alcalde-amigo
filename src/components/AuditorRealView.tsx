import React, { useState, useEffect } from 'react';
import {
  TerritorySelection,
  DivipolaMunicipio,
  TerritoryAuditResult,
  PaaItem,
  PaaYearSummary,
  PublicTenderItem,
  FEATURED_MUNICIPIOS,
  fetchColombiaDivipola,
  fetchTerritorySecopAudit,
  fetchPaaLast7Years,
  fetchPublicTenders,
  fetchSecopAuditByYear,
  fetchPaaDetailItems
} from '../services/openDataAudit';
import { formatCOP } from '../utils/formatters';
import {
  Search, ShieldAlert, ExternalLink, RefreshCw, Zap, CheckCircle2,
  AlertTriangle, Building2, Globe, MapPin, FileText, Info
} from 'lucide-react';

interface AuditorRealViewProps {
  activeTerritory: TerritorySelection;
  onChangeTerritory: (territory: TerritorySelection, auditData: TerritoryAuditResult | null) => void;
  cachedAudit: TerritoryAuditResult | null;
  isTerritoryLocked?: boolean;
  canExportReports?: boolean;
}

export const AuditorRealView: React.FC<AuditorRealViewProps> = ({
  activeTerritory,
  onChangeTerritory,
  cachedAudit,
  isTerritoryLocked = false,
  canExportReports = false
}) => {
  const [activeSection, setActiveSection] = useState<'contratos' | 'paa' | 'licitaciones' | 'cruce'>('contratos');
  const [cruceEneroText, setCruceEneroText] = useState('');
  const [cruceCierreText, setCruceCierreText] = useState('');
  const [cruceSearch, setCruceSearch] = useState('');
  const [cruceCopied, setCruceCopied] = useState(false);
  const [actionPanel, setActionPanel] = useState<'none' | 'resumen' | 'videos'>('none');
  const [selectedContractor, setSelectedContractor] = useState<string | null>(null);
  const [contractorCopied, setContractorCopied] = useState(false);

  const openPrintablePdf = (
    title: string,
    subtitle: string,
    stats: Array<{ label: string; value: string; isAlert?: boolean }>,
    headers: string[],
    rowsHtml: string
  ) => {
    const w = window.open('', '_blank', 'width=1000,height=800');
    if (!w) {
      alert('Permite las ventanas emergentes para generar el PDF.');
      return;
    }
    const statsHtml = stats
      .map(
        s => `<div class="stat"><div class="stat-label">${s.label}</div><div class="stat-val" style="${s.isAlert ? 'color:#b91c1c' : ''}">${s.value}</div></div>`
      )
      .join('');
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
      <style>
        body{font-family:Arial,sans-serif;color:#0f172a;padding:24px;font-size:11px}
        h1{font-size:18px;margin:0 0 4px}
        .sub{color:#475569;margin-bottom:16px}
        .summary{display:flex;gap:16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-bottom:16px}
        .stat{flex:1}
        .stat-label{font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700}
        .stat-val{font-size:15px;font-weight:800;color:#0f172a}
        table{width:100%;border-collapse:collapse;font-size:10px}
        th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}
        th{background:#0f172a;color:#fff;font-weight:700}
        .badge-red{background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:4px;font-weight:700;display:inline-block}
        .badge-gray{background:#f1f5f9;color:#475569;padding:2px 6px;border-radius:4px;display:inline-block}
        @media print{body{padding:0}}
      </style></head><body>
      <h1>${title}</h1>
      <div class="sub">${subtitle} • Generado: ${new Date().toLocaleString('es-CO')}</div>
      <div class="summary">${statsHtml}</div>
      <table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>setTimeout(()=>{window.print();},400);</script>
      </body></html>`);
    w.document.close();
  };
  const [verifyCopied, setVerifyCopied] = useState(false);
  const [panelCopied, setPanelCopied] = useState(false);
  const [cruceResult, setCruceResult] = useState<{
    relleno: Array<{ nombre: string; valorInicial: number; valorFinal: number; diferencia: number; url?: string }>;
    traslados: Array<{ nombre: string; valorInicial: number; valorFinal: number; diferencia: number; url?: string }>;
    iguales: Array<{ nombre: string; valorInicial: number; url?: string }>;
  } | null>(null);
  const [paaData, setPaaData] = useState<{ items: PaaItem[]; resumenPorAnio: PaaYearSummary[]; error?: string } | null>(null);
  const [loadingPaa, setLoadingPaa] = useState(false);
  const [tendersData, setTendersData] = useState<{ tenders: PublicTenderItem[]; error?: string } | null>(null);
  const [loadingTenders, setLoadingTenders] = useState(false);
  const [selectedPaaYear, setSelectedPaaYear] = useState<string | null>(null);
  const [paaYearAudit, setPaaYearAudit] = useState<TerritoryAuditResult | null>(null);
  const [loadingPaaYear, setLoadingPaaYear] = useState(false);
  const [municipiosList, setMunicipiosList] = useState<DivipolaMunicipio[]>(FEATURED_MUNICIPIOS);
  const [scope, setScope] = useState<'municipio' | 'departamento' | 'nacional'>(activeTerritory.scope);
  const [selectedDepto, setSelectedDepto] = useState<string>(activeTerritory.departamento || 'Cundinamarca');
  const [selectedMuni, setSelectedMuni] = useState<string>(activeTerritory.municipio || 'Guaduas');

  const [auditResult, setAuditResult] = useState<TerritoryAuditResult | null>(cachedAudit);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');

  useEffect(() => {
    fetchColombiaDivipola().then(list => {
      if (list && list.length > 0) setMunicipiosList(list);
    });
  }, []);

  // Cargar auditoría inicial si aún no existe en caché
  useEffect(() => {
    if (!auditResult) {
      handleTrainAndAudit(activeTerritory);
    }
  }, []);

  const departamentos = Array.from(new Set(municipiosList.map(m => m.departamento))).sort();
  const municipiosDelDepto = municipiosList
    .filter(m => m.departamento === selectedDepto)
    .map(m => m.municipio)
    .sort();

  const handleTrainAndAudit = async (overrideTerritory?: TerritorySelection) => {
    const target: TerritorySelection = overrideTerritory || {
      scope,
      departamento: scope === 'nacional' ? 'Colombia' : selectedDepto,
      municipio: scope === 'municipio' ? selectedMuni : scope === 'departamento' ? selectedDepto : 'Colombia'
    };

    setIsLoading(true);
    setPaaData(null);
    setTendersData(null);
    const result = await fetchTerritorySecopAudit(target);
    setAuditResult(result);
    onChangeTerritory(target, result);
    setIsLoading(false);

    // Precarga en segundo plano (PAA 7 años y Licitaciones Públicas) para respuesta instantánea
    setTimeout(async () => {
      try {
        const paa = await fetchPaaLast7Years(target);
        setPaaData(paa);
      } catch {}
    }, 600);

    setTimeout(async () => {
      try {
        const tenders = await fetchPublicTenders(target);
        setTendersData(tenders);
      } catch {}
    }, 1400);
  };

  const handleOpenPaa = async () => {
    setActiveSection('paa');
    if (!paaData && !loadingPaa) {
      setLoadingPaa(true);
      const res = await fetchPaaLast7Years(activeTerritory);
      setPaaData(res);
      setLoadingPaa(false);
    }
  };

  const handleSelectPaaYear = async (year: string) => {
    setSelectedPaaYear(year);
    setLoadingPaaYear(true);
    const res = await fetchSecopAuditByYear(activeTerritory, year);
    setPaaYearAudit(res);
    setLoadingPaaYear(false);
  };

  const handleOpenTenders = async () => {
    setActiveSection('licitaciones');
    if (!tendersData && !loadingTenders) {
      setLoadingTenders(true);
      const res = await fetchPublicTenders(activeTerritory);
      setTendersData(res);
      setLoadingTenders(false);
    }
  };

  const handleQuickSelect = (depto: string, muni: string) => {
    setScope('municipio');
    setSelectedDepto(depto);
    setSelectedMuni(muni);
    handleTrainAndAudit({ scope: 'municipio', departamento: depto, municipio: muni });
  };

  const filteredContracts = (auditResult?.contratos || []).filter(c => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      c.objeto.toLowerCase().includes(q) ||
      c.contratista.toLowerCase().includes(q) ||
      c.entidad.toLowerCase().includes(q) ||
      c.idContrato.toLowerCase().includes(q)
    );
  });

  const territoryLabel =
    activeTerritory.scope === 'nacional'
      ? 'Colombia (Nivel Nacional)'
      : activeTerritory.scope === 'departamento'
      ? `Departamento de ${activeTerritory.departamento}`
      : `${activeTerritory.municipio}, ${activeTerritory.departamento}`;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 animate-fadeIn">
      {/* Banner Principal + Selector Dinámico */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-extrabold mb-2">
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>Auditoría Pública en Tiempo Real • Datos Abiertos Colombia</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              Auditoría: <span className="text-emerald-700">{territoryLabel}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
              Consulta directa a contratos públicos reales (SECOP II / <code className="bg-slate-100 px-1 rounded">datos.gov.co</code>).
              Cero cifras inventadas: cada peso y alerta tiene enlace directo a la fuente oficial.
            </p>
          </div>

          {/* Indicador si el acceso es fijo por link directo */}
          {isTerritoryLocked && (
            <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-emerald-300 text-xs font-black border border-slate-700">
              🔒 Acceso Directo Fijo: {activeTerritory.municipio}
            </span>
          )}
        </div>

        {/* Selector de todo Colombia + Botón Entrenar (oculto si el acceso es fijo por link directo) */}
        {!isTerritoryLocked && (
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Alcance de Auditoría</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as any)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
            >
              <option value="municipio">Municipio específico</option>
              <option value="departamento">Departamento completo</option>
              <option value="nacional">Nivel Nacional (Colombia)</option>
            </select>
          </div>

          {scope !== 'nacional' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Departamento</label>
              <select
                value={selectedDepto}
                onChange={(e) => {
                  const newDepto = e.target.value;
                  setSelectedDepto(newDepto);
                  const firstMuni = municipiosList.find(m => m.departamento === newDepto)?.municipio || '';
                  if (firstMuni) setSelectedMuni(firstMuni);
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
              >
                {departamentos.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          )}

          {scope === 'municipio' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Municipio ({municipiosDelDepto.length})</label>
              <select
                value={selectedMuni}
                onChange={(e) => setSelectedMuni(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
              >
                {municipiosDelDepto.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleTrainAndAudit()}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
          >
            {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            <span>{isLoading ? 'Consultando Datos Oficiales...' : 'Entrenar / Activar Territorio'}</span>
          </button>
        </div>
        )}

        {/* Pestañas de Auditoría: Contratos / PAA 7 años / Licitaciones Públicas */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveSection('contratos')}
            title="Contratos ya firmados, pagos ejecutados y alertas"
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex flex-col items-start ${
              activeSection === 'contratos'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>📄 Contratos (SECOP II)</span>
            <span className={`text-[10px] font-medium ${activeSection === 'contratos' ? 'text-emerald-100' : 'text-slate-500'}`}>
              Plata firmada y pagada
            </span>
          </button>
          <button
            type="button"
            onClick={handleOpenPaa}
            title="Lo que la entidad planeó comprar cada año"
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex flex-col items-start ${
              activeSection === 'paa'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>📅 Plan Anual de Adquisiciones (7 años)</span>
            <span className={`text-[10px] font-medium ${activeSection === 'paa' ? 'text-emerald-100' : 'text-slate-500'}`}>
              Lo planeado por año
            </span>
          </button>
          <button
            type="button"
            onClick={handleOpenTenders}
            title="Concursos públicos previos donde compiten empresas"
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex flex-col items-start ${
              activeSection === 'licitaciones'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>🏛️ Licitaciones Públicas</span>
            <span className={`text-[10px] font-medium ${activeSection === 'licitaciones' ? 'text-emerald-100' : 'text-slate-500'}`}>
              Concursos abiertos previos
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('cruce')}
            title="Compara Enero vs. Cierre para detectar proyectos relleno y traslados"
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex flex-col items-start ${
              activeSection === 'cruce'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
            }`}
          >
            <span>⚖️ Cruce PAA: Relleno vs. Traslados</span>
            <span className={`text-[10px] font-medium ${activeSection === 'cruce' ? 'text-indigo-100' : 'text-indigo-600'}`}>
              Compara Enero vs. Cierre
            </span>
          </button>
        </div>
      </div>

      {/* Error de red si aplica */}
      {auditResult?.error && !isLoading && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs text-amber-900 font-semibold flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              No se pudo completar la consulta en línea ({auditResult.error}). Verifica tu conexión o intenta nuevamente. No se muestran datos simulados.
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleTrainAndAudit(activeTerritory)}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reintentar consulta</span>
          </button>
        </div>
      )}

      {/* Pantalla de carga inmediata para Contratos SECOP II */}
      {activeSection === 'contratos' && isLoading && (
        <div className="bg-white rounded-3xl p-12 border border-slate-200 shadow-2xs text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
          <h3 className="text-base font-black text-slate-900">Consultando SECOP II en tiempo real...</h3>
          <p className="text-xs text-slate-500">
            Descargando contratos reales, pagos y alertas oficiales para {territoryLabel} desde datos.gov.co.
          </p>
        </div>
      )}

      {/* Métricas Exactas Verificables (Pestaña Contratos) */}
      {activeSection === 'contratos' && !isLoading && auditResult && !auditResult.error && (
        <>
          {/* Resumen Superior: Dinero en Alertas */}
          <div className={`rounded-3xl p-5 border shadow-2xs flex flex-wrap items-center justify-between gap-4 ${
            auditResult.totalDineroEnAlertasCop > 0
              ? 'bg-red-50/80 border-red-200 text-red-950'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
          }`}>
            <div className="flex items-center gap-3">
              <ShieldAlert className={`w-7 h-7 shrink-0 ${auditResult.totalDineroEnAlertasCop > 0 ? 'text-red-600' : 'text-emerald-600'}`} />
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider block">
                  Resumen Superior • Dinero en Alertas / Riesgo de Ejecución (SECOP II)
                </span>
                <p className="text-xs opacity-80">
                  Suma única de contratos con alertas verificables (vencidos sin cerrar, sobrepagos, adiciones o contratación directa de alto monto).
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black font-mono">{formatCOP(auditResult.totalDineroEnAlertasCop)}</div>
              <span className="text-[11px] font-bold">{auditResult.contratosConAlerta} alertas detectadas</span>
            </div>
          </div>

          {/* BARRA DE ACCIONES PRÁCTICAS (SOLO CON CLAVE ADMIN 0777) */}
          {canExportReports && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-800">⚡ Acciones Rápidas con estos Datos Reales:</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const topAlerts = auditResult.alertas.slice(0, 15).map((a, i) => `${i + 1}. [${a.titulo}] ${a.descripcion} | Fuente: ${a.urlFuente || 'datos.gov.co'}`).join('\n');
                    const paaSummary = paaData?.resumenPorAnio?.length
                      ? paaData.resumenPorAnio.map(y => `- ${y.anio}: ${formatCOP(y.totalPlaneadoCop)} (${y.cantidad} ítems)`).join('\n')
                      : 'PAA aún no cargado en memoria';
                    const tendersSummary = tendersData?.tenders?.length
                      ? `${tendersData.tenders.length} licitaciones públicas cargadas`
                      : 'Licitaciones aún no cargadas en memoria';

                    const payload = `VERIFICAR PAQUETE GLOBAL EN ANTIGRAVITY (NO INVENTAR CIFRAS):\nTerritorio: ${territoryLabel}\nFecha consulta: ${auditResult.fechaConsulta}\nFuente: ${auditResult.fuenteOficial}\nTotal Contratos: ${auditResult.totalContratos}\nMonto Contratado: ${formatCOP(auditResult.totalContratadoCop)}\nPagado Reportado: ${auditResult.totalPagadoCop !== null ? formatCOP(auditResult.totalPagadoCop) : 'No reportado'}\nDinero en Alertas: ${formatCOP(auditResult.totalDineroEnAlertasCop)} (${auditResult.contratosConAlerta} alertas)\n\n--- PAA ÚLTIMOS 7 AÑOS ---\n${paaSummary}\n\n--- LICITACIONES PÚBLICAS ---\n${tendersSummary}\n\n--- PRINCIPALES ALERTAS ---\n${topAlerts}`;
                    navigator.clipboard.writeText(payload);
                    setVerifyCopied(true);
                    setTimeout(() => setVerifyCopied(false), 2500);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
                >
                  {verifyCopied ? '✓ Paquete Global Copiado' : '🔍 Exportar Todo para Verificar'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const rowsHtml = auditResult.alertas.slice(0, 60).map((a, i) =>
                      `<tr><td>${i + 1}</td><td><span class="${a.severidad === 'alta' ? 'badge-red' : 'badge-gray'}">${a.titulo}</span></td><td>${a.descripcion}</td><td><a href="${a.urlFuente || 'https://www.datos.gov.co/d/jbjy-vk9h'}" target="_blank">Verificar</a></td></tr>`
                    ).join('');
                    openPrintablePdf(
                      `Reporte General SECOP II - ${territoryLabel}`,
                      `Fuente oficial: Datos Abiertos Colombia (SECOP II)`,
                      [
                        { label: 'Total Contratos', value: String(auditResult.totalContratos) },
                        { label: 'Monto Contratado', value: formatCOP(auditResult.totalContratadoCop) },
                        { label: 'Dinero en Alertas', value: formatCOP(auditResult.totalDineroEnAlertasCop), isAlert: true },
                        { label: 'Alertas', value: String(auditResult.contratosConAlerta), isAlert: true }
                      ],
                      ['#', 'Alerta / Gravedad', 'Detalle del Hallazgo', 'SECOP'],
                      rowsHtml
                    );
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-black cursor-pointer"
                >
                  📄 Descargar Reporte PDF
                </button>

                <button
                  type="button"
                  onClick={() => setActionPanel(actionPanel === 'resumen' ? 'none' : 'resumen')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border ${
                    actionPanel === 'resumen'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  💬 Redactar Resumen Conversacional
                </button>

                <button
                  type="button"
                  onClick={() => setActionPanel(actionPanel === 'videos' ? 'none' : 'videos')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border ${
                    actionPanel === 'videos'
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
                  }`}
                >
                  🎬 Ideas de Videos Virales
                </button>
              </div>
            </div>

            {actionPanel === 'resumen' && (() => {
              const temas = [
                {
                  id: 'top4',
                  titulo: '🏢 Top Empresas / Fundaciones con Más Contratos',
                  items: auditResult.topContratistas.slice(0, 4).map((tc, idx) => ({
                    id: `top-${idx}`,
                    severidad: 'alta' as const,
                    titulo: tc.nombre,
                    descripcion: `${tc.nombre}: ${tc.contratos} contratos por ${formatCOP(tc.montoTotal)}`,
                    urlFuente: 'https://www.datos.gov.co/d/jbjy-vk9h'
                  })),
                  texto: () =>
                    `En ${territoryLabel} estas son las empresas/fundaciones privadas que más contratos acumulan en SECOP II:\n` +
                    auditResult.topContratistas.slice(0, 4).map((tc, i) => `${i + 1}. ${tc.nombre}: ${tc.contratos} contratos por ${formatCOP(tc.montoTotal)}`).join('\n') +
                    `\nFuente: https://www.datos.gov.co/d/jbjy-vk9h`
                },
                {
                  id: 'dnp-solucion',
                  titulo: '📊 Gestión DNP + Recomendación Constructiva',
                  items: [{ id: 'dnp-1', severidad: 'media' as const, titulo: 'DNP', descripcion: 'Recomendación' }],
                  texto: () =>
                    `En ${territoryLabel} hay ${formatCOP(auditResult.totalDineroEnAlertasCop)} en contratos con alertas (${auditResult.contratosConAlerta} alertas) y un ${auditResult.porcentajeEjecucionFinanciera !== null ? auditResult.porcentajeEjecucionFinanciera + '%' : 'bajo %'} de pago reportado. En vez de repetir contratos o dejar obras vencidas sin cerrar, recomendamos al Alcalde priorizar las metas atrasadas del Plan de Desarrollo (agua potable, vías terciarias y agro) para mejorar la calificación ante el DNP (TerriData: https://terridata.dnp.gov.co/).`
                },
                {
                  id: 'renta-2013',
                  titulo: '⚖️ Declaración de Renta del Alcalde (Ley 2013/2019)',
                  items: [{ id: 'renta-1', severidad: 'info' as const, titulo: 'Ley 2013', descripcion: 'Verificar' }],
                  texto: () =>
                    `Por la Ley 2013 de 2019, todo alcalde debe publicar cada año su declaración de bienes, rentas y conflictos de interés. Su omisión puede constituir falta disciplinaria grave o gravísima. Puedes verificar el cumplimiento de ${territoryLabel} directamente en Función Pública: https://www.funcionpublica.gov.co/fdci`
                },
                {
                  id: 'overpay',
                  titulo: '🚨 Sobrepagos Reales (> $10.000)',
                  items: auditResult.alertas.filter(a => a.id.startsWith('overpay-')),
                  texto: (items: typeof auditResult.alertas) =>
                    `En ${territoryLabel} detectamos ${items.length} contrato(s) donde lo pagado supera el valor del contrato por más de $10.000 COP. Ejemplo: ${items[0].descripcion} (Fuente: ${items[0].urlFuente}). Camino legal: exigir aclaración financiera bajo Ley 1712/2014.`
                },
                {
                  id: 'conc',
                  titulo: '🚨 Concentración de Contratación',
                  items: auditResult.alertas.filter(a => a.id.startsWith('conc-')),
                  texto: (items: typeof auditResult.alertas) =>
                    `En ${territoryLabel} encontramos ${items.length} contratista(s) privados acumulando múltiples contratos seguidos. Ejemplo: ${items[0].descripcion} (Fuente: ${items[0].urlFuente}). Oportunidad: revisar pluralidad de oferentes en SECOP II.`
                },
                {
                  id: 'direct',
                  titulo: '🚨 Contratación Directa ("a dedo") >= $50M a Privados',
                  items: auditResult.alertas.filter(a => a.id.startsWith('direct-')),
                  texto: (items: typeof auditResult.alertas) =>
                    `Se asignaron ${items.length} contratos directos de alto monto a particulares sin licitación abierta. Ejemplo: ${items[0].descripcion} (Fuente: ${items[0].urlFuente}). Camino: solicitar justificación técnica bajo Ley 850/2003.`
                },
                {
                  id: 'venc',
                  titulo: '🚨 Contratos Vencidos (> 30 días) sin Cerrar',
                  items: auditResult.alertas.filter(a => a.id.startsWith('venc-') && a.severidad === 'alta'),
                  texto: (items: typeof auditResult.alertas) =>
                    `Hay ${items.length} contratos en ${territoryLabel} que llevan más de 30 días vencidos y siguen figurando "En ejecución". Ejemplo: ${items[0].descripcion} (Fuente: ${items[0].urlFuente}). Oportunidad: exigir actas de entrega o liquidación.`
                },
                {
                  id: 'add',
                  titulo: '🟡 Adiciones y Prórrogas',
                  items: auditResult.alertas.filter(a => a.id.startsWith('add-')),
                  texto: (items: typeof auditResult.alertas) =>
                    `Se registraron ${items.length} contratos con adiciones o prórrogas. Ejemplo: ${items[0].descripcion} (Fuente: ${items[0].urlFuente}).`
                }
              ].filter(t => t.items.length > 0);

              const allText = `RESUMEN CONVERSACIONAL POR TEMAS (${territoryLabel}):\n\n` + temas.map(t => `${t.titulo}:\n${t.texto(t.items)}`).join('\n\n');

              return (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-900">💬 Resumen Conversacional por Gravedad ({temas.length} temas)</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(allText);
                        setPanelCopied(true);
                        setTimeout(() => setPanelCopied(false), 2000);
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {panelCopied ? '✓ Todo Copiado' : '📋 Copiar Todo'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {temas.map(t => {
                      const txt = t.texto(t.items);
                      return (
                        <div key={t.id} className="bg-white p-3 rounded-xl border border-emerald-100 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-slate-900">{t.titulo}</span>
                            <button
                              type="button"
                              onClick={() => navigator.clipboard.writeText(`${t.titulo}\n${txt}`)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-200 cursor-pointer"
                            >
                              Copiar este tema
                            </button>
                          </div>
                          <p className="text-slate-700 leading-relaxed">{txt}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {actionPanel === 'videos' && (() => {
              const videoTemas = [
                {
                  id: 'v-top4',
                  titulo: '🎥 Video: Las Empresas que Más Contratan',
                  items: auditResult.topContratistas.slice(0, 4).map((tc, idx) => ({
                    id: `vtop-${idx}`,
                    severidad: 'alta' as const,
                    titulo: tc.nombre,
                    descripcion: `${tc.nombre}: ${tc.contratos} contratos`,
                    urlFuente: 'https://www.datos.gov.co/d/jbjy-vk9h'
                  })),
                  guion: () =>
                    `Gancho (0-3s): "¿Quiénes se están llevando más contratos en ${territoryLabel}?"\nCuerpo: "Revisamos SECOP II y el Top de contratistas privados es: ${auditResult.topContratistas.slice(0, 3).map(tc => `${tc.nombre} (${tc.contratos} contratos por ${formatCOP(tc.montoTotal)})`).join(', ')}."\nCierre: "Datos 100% públicos. ¿Crees que hay pluralidad?"`
                },
                {
                  id: 'v-dnp',
                  titulo: '🎥 Video: Crítica + Solución (DNP y Metas)',
                  items: [{ id: 'vdnp-1', severidad: 'media' as const, titulo: 'DNP', descripcion: 'DNP' }],
                  guion: () =>
                    `Gancho (0-3s): "¿Por qué el municipio tiene baja calificación en el DNP y metas atrasadas?"\nCuerpo: "En ${territoryLabel} vemos ${formatCOP(auditResult.totalDineroEnAlertasCop)} en contratos con alertas. Si esos recursos se reorientan a agua, vías y metas del Plan de Desarrollo, la gestión cambia."\nCierre: "Criticar con datos y proponer soluciones es construir municipio."`
                },
                {
                  id: 'v-conc',
                  titulo: '🎥 Video: Concentración de Contratos',
                  items: auditResult.alertas.filter(a => a.id.startsWith('conc-')),
                  guion: (items: typeof auditResult.alertas) =>
                    `Gancho (0-3s): "¿Sabías que en ${territoryLabel} un solo contratista privado se llevó decenas de contratos?"\nCuerpo: "${items[0].descripcion}"\nCierre: "Los datos son públicos en SECOP II. ¿Crees que hay igualdad de oportunidades?"`
                },
                {
                  id: 'v-venc',
                  titulo: '🎥 Video: Contratos Vencidos sin Cerrar',
                  items: auditResult.alertas.filter(a => a.id.startsWith('venc-') && a.severidad === 'alta'),
                  guion: (items: typeof auditResult.alertas) =>
                    `Gancho (0-3s): "En ${territoryLabel} hay ${items.length} contratos vencidos hace meses que siguen figurando en ejecución."\nCuerpo: "Por ejemplo: ${items[0].descripcion}"\nCierre: "¿Dónde están las actas de entrega de estas obras? Comenta tu vereda."`
                },
                {
                  id: 'v-dir',
                  titulo: '🎥 Video: Contratos Directos a Privados',
                  items: auditResult.alertas.filter(a => a.id.startsWith('direct-')),
                  guion: (items: typeof auditResult.alertas) =>
                    `Gancho (0-3s): "¿Por qué en ${territoryLabel} se asignaron ${items.length} contratos de más de 50 millones sin licitación abierta?"\nCuerpo: "${items[0].descripcion}"\nCierre: "La transparencia se exige con datos reales."`
                },
                {
                  id: 'v-over',
                  titulo: '🎥 Video: Pagos Superiores al Contrato',
                  items: auditResult.alertas.filter(a => a.id.startsWith('overpay-')),
                  guion: (items: typeof auditResult.alertas) =>
                    `Gancho (0-3s): "Alerta en ${territoryLabel}: encontramos ${items.length} contrato(s) donde lo pagado supera el valor inicial."\nCuerpo: "${items[0].descripcion}"\nCierre: "Todo verificable en SECOP II."`
                }
              ].filter(v => v.items.length > 0);

              const allVideos = `GUIONES DE VIDEOS VIRALES (${territoryLabel}):\n\n` + videoTemas.map(v => `${v.titulo}\n${v.guion(v.items)}`).join('\n\n');

              return (
                <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-indigo-900">🎬 Ideas de Videos por Tema ({videoTemas.length} guiones)</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(allVideos);
                        setPanelCopied(true);
                        setTimeout(() => setPanelCopied(false), 2000);
                      }}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {panelCopied ? '✓ Todos Copiados' : '📋 Copiar Todos'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {videoTemas.map(v => {
                      const g = v.guion(v.items);
                      return (
                        <div key={v.id} className="bg-white p-3 rounded-xl border border-indigo-100 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-slate-900">{v.titulo}</span>
                            <button
                              type="button"
                              onClick={() => navigator.clipboard.writeText(`${v.titulo}\n${g}`)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-[10px] border border-indigo-200 cursor-pointer"
                            >
                              Copiar este guión
                            </button>
                          </div>
                          <pre className="text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">{g}</pre>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Contratos Encontrados (Muestra)</span>
              <div className="text-2xl font-black text-slate-900 mt-1 font-mono">{auditResult.totalContratos}</div>
              <span className="text-[11px] text-emerald-700 font-semibold">
                {auditResult.contratosActivos} en ejecución • {auditResult.contratosTerminados} terminados
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Monto Total Contratado</span>
              <div className="text-xl font-black text-emerald-700 mt-1 font-mono">
                {auditResult.totalContratos > 0 ? formatCOP(auditResult.totalContratadoCop) : 'Sin registros'}
              </div>
              <span className="text-[11px] text-slate-500">Suma exacta SECOP II</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Avance Financiero Pagado</span>
              <div className="text-2xl font-black text-teal-700 mt-1 font-mono">
                {auditResult.porcentajeEjecucionFinanciera !== null
                  ? `${auditResult.porcentajeEjecucionFinanciera}%`
                  : 'No reportado'}
              </div>
              <span className="text-[11px] text-slate-500">
                {auditResult.totalPagadoCop !== null
                  ? `Pagado: ${formatCOP(auditResult.totalPagadoCop)}`
                  : 'Dato de pagos no disponible en fuente oficial'}
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Alertas Detectadas</span>
              <div className={`text-2xl font-black mt-1 font-mono ${auditResult.contratosConAlerta > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {auditResult.contratosConAlerta}
              </div>
              <span className="text-[11px] text-slate-500">Adiciones, vencidos o concentración</span>
            </div>
          </div>

          {/* GRÁFICA VISUAL: TOP 4 EMPRESAS / FUNDACIONES PRIVADAS + LEY 2013 & DNP */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-black text-slate-900">🏢 Top 4 Empresas / Fundaciones con Más Contratos</h3>
                <span className="text-[10px] font-bold text-slate-500">Solo privados (SECOP II)</span>
              </div>
              {auditResult.topContratistas.length === 0 ? (
                <p className="text-xs text-slate-500">Sin contratistas privados recurrentes en esta muestra.</p>
              ) : (() => {
                const top4 = auditResult.topContratistas.slice(0, 4);
                const maxMonto = Math.max(...top4.map(x => x.montoTotal), 1);
                return (
                  <div className="space-y-2.5">
                    {top4.map((tc, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedContractor(selectedContractor === tc.nombre ? null : tc.nombre)}
                        className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer space-y-1 text-xs ${
                          selectedContractor === tc.nombre
                            ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400'
                            : 'bg-white border-transparent hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex justify-between font-bold text-slate-800 gap-2">
                          <span className="truncate">{i + 1}. {tc.nombre}</span>
                          <span className="font-mono text-emerald-700 shrink-0">{tc.contratos} contr. • {formatCOP(tc.montoTotal)}</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                            style={{ width: `${Math.max(8, Math.round((tc.montoTotal / maxMonto) * 100))}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-emerald-700 font-bold block">
                          {selectedContractor === tc.nombre ? '▼ Ocultar cuadro comparativo' : '▶ Clic para ver cuadro comparativo de pruebas'}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-black text-slate-900">⚖️ Declaración de Renta (Ley 2013) & Desempeño DNP</h3>
                <span className="text-[10px] font-bold text-emerald-700">Verificación Oficial</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <a
                  href="https://www.funcionpublica.gov.co/fdci"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 space-y-1 block"
                >
                  <div className="font-black text-slate-900 flex items-center justify-between">
                    <span>📄 Renta Alcalde</span>
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Verifica en Función Pública si subió su declaración anual (Ley 2013/2019).
                  </p>
                </a>
                <a
                  href="https://terridata.dnp.gov.co/"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 space-y-1 block"
                >
                  <div className="font-black text-slate-900 flex items-center justify-between">
                    <span>📊 Calificación DNP</span>
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Revisa el ranking MDM y cumplimiento de metas en TerriData DNP.
                  </p>
                </a>
              </div>
            </div>
          </div>

          {/* CUADRO COMPARATIVO DE PRUEBAS POR CONTRATISTA (SI SE SELECCIONÓ UNO DEL TOP 4) */}
          {selectedContractor && (() => {
            const rawList = auditResult.contratos.filter(c => c.contratista === selectedContractor);
            const todayIso = new Date().toISOString().substring(0, 10);
            const getIrregularidad = (c: typeof rawList[0]) => {
              const flags: string[] = [];
              let score = 0;
              if (c.valorPagado !== null && c.valorContrato > 0 && c.valorPagado > c.valorContrato + 10000) {
                flags.push('Sobrepago > $10k');
                score += 100;
              }
              if (c.modalidad.toLowerCase().includes('directa') && c.valorContrato >= 50000000) {
                flags.push('Directa >= $50M');
                score += 90;
              }
              if (c.fechaFin !== 'Sin fecha' && c.fechaFin < todayIso && c.estado.toLowerCase().includes('ejecuci')) {
                flags.push('Vencido sin cerrar');
                score += 80;
              }
              if (c.esAdicionOReajuste) {
                flags.push('Adición/Prórroga');
                score += 50;
              }
              return { label: flags.length > 0 ? flags.join(' • ') : 'Sin alerta automática', score };
            };

            const cList = [...rawList].sort((a, b) => getIrregularidad(b).score - getIrregularidad(a).score || b.valorContrato - a.valorContrato);
            const totalMonto = cList.reduce((acc, c) => acc + c.valorContrato, 0);
            const vencidosList = cList.filter(c => getIrregularidad(c).label.includes('Vencido sin cerrar'));
            const minimaList = cList.filter(c => c.modalidad.toLowerCase().includes('mínima') || c.modalidad.toLowerCase().includes('minima'));

            const exportTable =
              `ACTÚA COMO ABOGADO SENIOR EXPERTO EN CONTRATACIÓN ESTATAL EN COLOMBIA.\n` +
              `Con base EXCLUSIVAMENTE en los siguientes datos reales de SECOP II (no inventes cifras ni hechos), redacta DOS documentos listos para radicar y descargar en PDF:\n` +
              `1) QUEJA DISCIPLINARIA dirigida a la PROCURADURÍA GENERAL DE LA NACIÓN contra el Supervisor de cada contrato vencido sin cerrar (citando Ley 1474/2011 Arts. 83-84, Ley 1952/2019 y Ley 1150/2007 Art. 11, y la afectación a los indicadores de gestión contractual).\n` +
              `2) DENUNCIA FISCAL dirigida a la CONTRALORÍA DE CUNDINAMARCA por presunto riesgo/detrimento patrimonial y posible fraccionamiento (Ley 610/2000, Art. 267/272 Constitución).\n\n` +
              `CONTRATISTA: ${selectedContractor} (${territoryLabel})\n` +
              `• Total Contratos: ${cList.length} por ${formatCOP(totalMonto)}\n` +
              `• Contratos de Mínima Cuantía: ${minimaList.length}\n` +
              `• Contratos Vencidos sin Cerrar: ${vencidosList.length} por ${formatCOP(vencidosList.reduce((a, b) => a + b.valorContrato, 0))}\n\n` +
              `DETALLE DE CONTRATOS Y PRUEBAS OFICIALES:\n` +
              cList.map((c, idx) => `${idx + 1}. [${getIrregularidad(c).label}] [${c.fechaFirma} -> ${c.fechaFin}] ${formatCOP(c.valorContrato)} (${c.modalidad}) | Estado: ${c.estado} | Supervisor: ${c.supervisor || 'No reportado en SECOP II'} | Objeto: ${c.objeto} | Link: ${c.urlProceso}`).join('\n');

            const handleDownloadPdf = () => {
              const w = window.open('', '_blank', 'width=1000,height=800');
              if (!w) {
                alert('Permite las ventanas emergentes para generar el PDF.');
                return;
              }
              const rowsHtml = cList.map((c, idx) => {
                const irr = getIrregularidad(c).label;
                const isAlert = irr !== 'Sin alerta automática';
                return `<tr>
                  <td>${idx + 1}</td>
                  <td><strong>${c.fechaFirma}</strong><br/><span style="color:#64748b">Fin: ${c.fechaFin}</span></td>
                  <td>${c.objeto}<br/><span style="color:#475569"><strong>Supervisor:</strong> ${c.supervisor || 'No reportado'}</span></td>
                  <td>${c.modalidad}<br/><span style="color:#64748b">${c.estado}</span></td>
                  <td style="text-align:right;font-weight:700;white-space:nowrap">${formatCOP(c.valorContrato)}</td>
                  <td><span class="${isAlert ? 'badge-red' : 'badge-gray'}">${irr}</span></td>
                  <td><a href="${c.urlProceso}" target="_blank">Ver SECOP</a></td>
                </tr>`;
              }).join('');

              w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Reporte_Auditoria_${selectedContractor}</title>
                <style>
                  body{font-family:Arial,sans-serif;color:#0f172a;padding:24px;font-size:11px}
                  h1{font-size:18px;margin:0 0 4px}
                  .sub{color:#475569;margin-bottom:16px}
                  .summary{display:flex;gap:16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-bottom:16px}
                  .stat{flex:1}
                  .stat-label{font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700}
                  .stat-val{font-size:15px;font-weight:800;color:#0f172a}
                  table{width:100%;border-collapse:collapse;font-size:10px}
                  th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}
                  th{background:#0f172a;color:#fff;font-weight:700}
                  .badge-red{background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:4px;font-weight:700;display:inline-block}
                  .badge-gray{background:#f1f5f9;color:#475569;padding:2px 6px;border-radius:4px;display:inline-block}
                  @media print{body{padding:0}}
                </style></head><body>
                <h1>Reporte de Auditoría y Pruebas: ${selectedContractor}</h1>
                <div class="sub">${territoryLabel} • Fuente oficial: Datos Abiertos Colombia (SECOP II) • Generado: ${new Date().toLocaleString('es-CO')}</div>
                <div class="summary">
                  <div class="stat"><div class="stat-label">Total Contratos</div><div class="stat-val">${cList.length}</div></div>
                  <div class="stat"><div class="stat-label">Monto Acumulado</div><div class="stat-val">${formatCOP(totalMonto)}</div></div>
                  <div class="stat"><div class="stat-label">Mínima Cuantía</div><div class="stat-val">${minimaList.length}</div></div>
                  <div class="stat"><div class="stat-label">Vencidos sin Cerrar</div><div class="stat-val" style="color:#b91c1c">${vencidosList.length}</div></div>
                </div>
                <table><thead><tr><th>#</th><th>Fechas</th><th>Objeto del Contrato</th><th>Modalidad / Estado</th><th>Valor</th><th>Irregularidad / Alerta</th><th>SECOP</th></tr></thead>
                <tbody>${rowsHtml}</tbody></table>
                <script>setTimeout(()=>{window.print();},400);</script>
                </body></html>`);
              w.document.close();
            };

            return (
              <div className="bg-white rounded-3xl p-5 border-2 border-emerald-400 shadow-md space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      📋 Cuadro Comparativo de Pruebas: <span className="text-emerald-700">{selectedContractor}</span> ({cList.length} contratos)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Ordenado de lo más grave a lo normal • {minimaList.length} de Mínima Cuantía • {vencidosList.length} vencidos sin cerrar.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canExportReports && (
                      <>
                        <button
                          type="button"
                          onClick={handleDownloadPdf}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
                        >
                          📄 Descargar Reporte PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(exportTable);
                            setContractorCopied(true);
                            setTimeout(() => setContractorCopied(false), 2500);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                        >
                          {contractorCopied ? '✓ Prompt Copiado para Antigravity' : '⚖️ Exportar Prompt Denuncia (Procuraduría y Contraloría)'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedContractor(null)}
                      className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      ✕ Cerrar
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Firma / Fin</th>
                        <th className="p-2.5">Objeto del Contrato</th>
                        <th className="p-2.5">Modalidad & Estado</th>
                        <th className="p-2.5 text-right">Valor</th>
                        <th className="p-2.5">Irregularidad / Alerta</th>
                        <th className="p-2.5 text-center">Prueba</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cList.map((c, idx) => {
                        const irr = getIrregularidad(c).label;
                        return (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="p-2.5 whitespace-nowrap font-mono text-[11px]">
                              <div className="font-bold text-slate-900">{c.fechaFirma}</div>
                              <div className="text-slate-500">Fin: {c.fechaFin}</div>
                            </td>
                            <td className="p-2.5 max-w-sm">
                              <p className="text-slate-800 line-clamp-2">{c.objeto}</p>
                            </td>
                            <td className="p-2.5 text-[11px]">
                              <div className="font-bold text-slate-800">{c.modalidad}</div>
                              <span className="text-slate-500">{c.estado}</span>
                            </td>
                            <td className="p-2.5 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                              {formatCOP(c.valorContrato)}
                            </td>
                            <td className="p-2.5">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                irr === 'Sin alerta automática'
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-red-100 text-red-900'
                              }`}>
                                {irr}
                              </span>
                            </td>
                            <td className="p-2.5 text-center">
                              <a href={c.urlProceso} target="_blank" rel="noreferrer" className="text-emerald-700 font-bold underline text-[11px]">
                                SECOP
                              </a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Qué está raro / embolatado */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-600" />
                  <span>Puntos Débiles y Alertas Automáticas</span>
                </h3>
                <span className="text-[11px] font-mono text-slate-500">Actualizado: {auditResult.fechaConsulta}</span>
              </div>

              {auditResult.alertas.length === 0 ? (
                <div className="p-6 bg-slate-50 rounded-2xl text-center text-xs text-slate-600">
                  No se detectaron alertas automáticas (adiciones, prórrogas o contratos vencidos en ejecución) en esta muestra de SECOP II.
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {(() => {
                    const groups = [
                      {
                        key: 'overpay',
                        label: '🚨 Sobrepagos detectados (pagado > contratado)',
                        severidad: 'alta',
                        items: auditResult.alertas.filter(a => a.id.startsWith('overpay-'))
                      },
                      {
                        key: 'direct',
                        label: '🚨 Contratación Directa ("a dedo") >= $50M a privados',
                        severidad: 'alta',
                        items: auditResult.alertas.filter(a => a.id.startsWith('direct-'))
                      },
                      {
                        key: 'venc-grave',
                        label: '🚨 Contratos vencidos hace más de 30 días sin cerrar',
                        severidad: 'alta',
                        items: auditResult.alertas.filter(a => a.id.startsWith('venc-') && a.severidad === 'alta')
                      },
                      {
                        key: 'conc',
                        label: '🚨 Concentración en contratistas privados (3+ contratos)',
                        severidad: 'alta',
                        items: auditResult.alertas.filter(a => a.id.startsWith('conc-'))
                      },
                      {
                        key: 'venc-media',
                        label: '🟡 Contratos vencidos entre 8 y 30 días en ejecución',
                        severidad: 'media',
                        items: auditResult.alertas.filter(a => a.id.startsWith('venc-') && a.severidad === 'media')
                      },
                      {
                        key: 'add',
                        label: '🟡 Contratos con Adición o Prórroga detectada',
                        severidad: 'media',
                        items: auditResult.alertas.filter(a => a.id.startsWith('add-'))
                      },
                      {
                        key: 'venc-menor',
                        label: '⚪ Desfases menores (1 a 7 días) aún en ejecución',
                        severidad: 'info',
                        items: auditResult.alertas.filter(a => a.id.startsWith('venc-') && a.severidad === 'info')
                      }
                    ].filter(g => g.items.length > 0);

                    return groups.map((g, gIdx) => (
                      <details
                        key={g.key}
                        open={gIdx === 0}
                        className={`rounded-2xl border text-xs ${
                          g.severidad === 'alta'
                            ? 'bg-red-50/70 border-red-200 text-red-950'
                            : g.severidad === 'media'
                            ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <summary className="p-3.5 font-black cursor-pointer flex items-center justify-between gap-2 select-none">
                          <span>{g.label}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/80 border border-current/20 font-mono text-[11px] shrink-0">
                            {g.items.length} caso(s) • Ver todos
                          </span>
                        </summary>
                        <div className="px-3.5 pb-3.5 space-y-2 border-t border-black/5 pt-2.5">
                          {g.items.map(alerta => (
                            <div key={alerta.id} className="p-3 rounded-xl bg-white/90 border border-black/10 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">{alerta.titulo}</span>
                                {alerta.urlFuente && (
                                  <a
                                    href={alerta.urlFuente}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 underline hover:opacity-80 shrink-0"
                                  >
                                    <span>Verificar</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              <p className="text-slate-600 leading-relaxed">{alerta.descripcion}</p>
                            </div>
                          ))}
                        </div>
                      </details>
                    ));
                  })()}
                </div>
              )}
            </div>

            {/* Top Contratistas */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
                <Building2 className="w-5 h-5 text-emerald-600" />
                <span>Principales Contratistas</span>
              </h3>

              {auditResult.topContratistas.length === 0 ? (
                <p className="text-xs text-slate-500">Sin contratistas registrados en esta muestra.</p>
              ) : (
                <div className="space-y-3">
                  {auditResult.topContratistas.map((tc, i) => (
                    <div key={i} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="font-bold text-slate-900 truncate" title={tc.nombre}>{tc.nombre}</div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600">{tc.contratos} contrato(s)</span>
                        <span className="font-mono font-black text-emerald-700">{formatCOP(tc.montoTotal)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tabla de Contratos Verificables */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                <span>Contratos Oficiales Verificables ({filteredContracts.length})</span>
              </h3>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Buscar objeto, contratista o ID..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {filteredContracts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                No se encontraron contratos en SECOP II para este filtro. Algunos municipios pequeños reportan parte de su contratación en SECOP I o en su portal de transparencia local.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="p-3">Fecha / Estado</th>
                      <th className="p-3">Entidad & Objeto</th>
                      <th className="p-3">Contratista</th>
                      <th className="p-3 text-right">Valor Contrato</th>
                      <th className="p-3 text-center">Fuente</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredContracts.slice(0, 30).map((c) => (
                      <tr key={c.idContrato} className="hover:bg-slate-50">
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">{c.fechaFirma}</div>
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {c.estado}
                          </span>
                        </td>
                        <td className="p-3 max-w-md">
                          <div className="text-[11px] font-bold text-emerald-800">{c.entidad}</div>
                          <p className="text-slate-700 line-clamp-2 mt-0.5">{c.objeto}</p>
                        </td>
                        <td className="p-3 max-w-[180px]">
                          <div className="font-semibold text-slate-900 truncate" title={c.contratista}>{c.contratista}</div>
                          <div className="text-[10px] font-mono text-slate-500">{c.modalidad}</div>
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                          {formatCOP(c.valorContrato)}
                        </td>
                        <td className="p-3 text-center">
                          <a
                            href={c.urlProceso}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] border border-emerald-200"
                          >
                            <span>SECOP</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
              <Info className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Fuente oficial: {auditResult.fuenteOficial}</span>
            </div>
          </div>
        </>
      )}

      {/* PESTAÑA 2: PLAN ANUAL DE ADQUISICIONES (ÚLTIMOS 7 AÑOS) */}
      {activeSection === 'paa' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-lg font-black text-slate-900">
                📅 Plan Anual de Adquisiciones (Últimos 7 Años)
              </h3>
              <p className="text-xs text-slate-500">
                Fuente oficial gratuita: Datos Abiertos Colombia - SECOP II PAA (datos.gov.co/d/b6m4-qgqv). Haz clic en cualquier año para profundizar.
              </p>
            </div>
            <a
              href="https://www.datos.gov.co/d/b6m4-qgqv"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200"
            >
              <span>Ver fuente PAA</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {loadingPaa ? (
            <div className="p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin" />
              <span>Consultando Plan Anual de Adquisiciones de los últimos 7 años...</span>
            </div>
          ) : paaData?.error ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <span>No se pudo consultar el PAA en línea ({paaData.error}).</span>
              <button
                type="button"
                onClick={async () => {
                  setLoadingPaa(true);
                  const res = await fetchPaaLast7Years(activeTerritory);
                  setPaaData(res);
                  setLoadingPaa(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs cursor-pointer"
              >
                🔄 Reintentar
              </button>
            </div>
          ) : !paaData || paaData.items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
              No se encontraron registros del Plan Anual de Adquisiciones en SECOP II para {territoryLabel} en los últimos 7 años.
            </div>
          ) : (
            <>
              {/* Resumen Consolidado de los 7 Años */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">
                    Resumen Consolidado (Últimos 7 Años)
                  </span>
                  <div className="text-xl font-black font-mono text-white">
                    {formatCOP(paaData.resumenPorAnio.reduce((acc, y) => acc + y.totalPlaneadoCop, 0))}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Total planeado en {paaData.resumenPorAnio.length} año(s) registrados
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canExportReports && (
                    <button
                      type="button"
                      onClick={() => {
                        const rowsHtml = paaData.resumenPorAnio.map(y =>
                          `<tr><td><strong>${y.anio}</strong></td><td>${y.cantidad}</td><td style="text-align:right;font-weight:700">${formatCOP(y.totalPlaneadoCop)}</td></tr>`
                        ).join('');
                        openPrintablePdf(
                          `Plan Anual de Adquisiciones (7 Años) - ${territoryLabel}`,
                          `Fuente oficial: Datos Abiertos Colombia (SECOP II PAA)`,
                          [
                            { label: 'Años Registrados', value: String(paaData.resumenPorAnio.length) },
                            { label: 'Total Planeado 7 Años', value: formatCOP(paaData.resumenPorAnio.reduce((a, y) => a + y.totalPlaneadoCop, 0)) }
                          ],
                          ['Año', 'Ítems', 'Total Planeado COP'],
                          rowsHtml
                        );
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                    >
                      📄 Descargar Reporte PDF
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {paaData.resumenPorAnio.map(y => (
                  <button
                    key={y.anio}
                    type="button"
                    onClick={() => handleSelectPaaYear(y.anio)}
                    className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                      selectedPaaYear === y.anio
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-400/50'
                        : 'bg-slate-50 hover:bg-emerald-50 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <div className={`text-sm font-black ${selectedPaaYear === y.anio ? 'text-white' : 'text-slate-900'}`}>{y.anio}</div>
                    <div className={`text-[11px] font-bold font-mono mt-0.5 ${selectedPaaYear === y.anio ? 'text-emerald-100' : 'text-emerald-700'}`}>
                      {formatCOP(y.totalPlaneadoCop)}
                    </div>
                    <div className={`text-[10px] ${selectedPaaYear === y.anio ? 'text-emerald-200' : 'text-slate-500'}`}>
                      {y.cantidad} ítems • Clic para auditar
                    </div>
                  </button>
                ))}
              </div>

              {/* Profundización del año seleccionado */}
              {selectedPaaYear && (
                <div className="bg-slate-50 rounded-2xl p-5 border border-emerald-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h4 className="text-sm font-black text-slate-900">
                      🔎 Profundización Año {selectedPaaYear}: Planeado vs. Contratado & Alertas por Gravedad
                    </h4>
                    <div className="flex items-center gap-2">
                      {canExportReports && paaYearAudit && (
                        <button
                          type="button"
                          onClick={() => {
                            const p = `AUDITA ESTE AÑO EN ANTIGRAVITY (NO INVENTAR CIFRAS):\nTerritorio: ${territoryLabel} | Año: ${selectedPaaYear}\nContratado SECOP II: ${formatCOP(paaYearAudit.totalContratadoCop)} (${paaYearAudit.totalContratos} contratos)\nPagado Reportado: ${paaYearAudit.totalPagadoCop !== null ? formatCOP(paaYearAudit.totalPagadoCop) : 'No reportado'}\nDinero en Alertas: ${formatCOP(paaYearAudit.totalDineroEnAlertasCop)}\n\nAlertas:\n${paaYearAudit.alertas.slice(0, 15).map((a, i) => `${i + 1}. [${a.titulo}] ${a.descripcion} | ${a.urlFuente || ''}`).join('\n')}`;
                            navigator.clipboard.writeText(p);
                          }}
                          className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                        >
                          🔍 Exportar Prompt Auditoría Año {selectedPaaYear}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPaaYear(null)}
                        className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        ✕ Cerrar año
                      </button>
                    </div>
                  </div>

                  {loadingPaaYear ? (
                    <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" />
                      <span>Cargando contratos y alertas reales del año {selectedPaaYear}...</span>
                    </div>
                  ) : paaYearAudit?.error ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                      No se pudo consultar el año {selectedPaaYear} ({paaYearAudit.error}).
                    </div>
                  ) : paaYearAudit && (
                    <div className="space-y-4">
                      {/* Resumen Superior del Año: Dinero en Alertas */}
                      <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        paaYearAudit.totalDineroEnAlertasCop > 0
                          ? 'bg-red-50 border-red-200 text-red-950'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}>
                        <div>
                          <span className="text-[10px] font-black uppercase block">
                            Dinero en Alertas / Riesgo ({selectedPaaYear})
                          </span>
                          <span className="text-xs opacity-80">
                            {paaYearAudit.alertas.length} alerta(s) ordenadas por gravedad
                          </span>
                        </div>
                        <div className="text-xl font-black font-mono">{formatCOP(paaYearAudit.totalDineroEnAlertasCop)}</div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Contratado SECOP II ({selectedPaaYear})</span>
                          <div className="text-lg font-black text-emerald-700 font-mono">{formatCOP(paaYearAudit.totalContratadoCop)}</div>
                          <span className="text-[11px] text-slate-500">{paaYearAudit.totalContratos} contratos</span>
                        </div>
                        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Pagado Reportado ({selectedPaaYear})</span>
                          <div className="text-lg font-black text-teal-700 font-mono">
                            {paaYearAudit.totalPagadoCop !== null ? formatCOP(paaYearAudit.totalPagadoCop) : 'No reportado'}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {paaYearAudit.porcentajeEjecucionFinanciera !== null ? `${paaYearAudit.porcentajeEjecucionFinanciera}% ejecutado` : 'Sin dato de pago'}
                          </span>
                        </div>
                        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Alertas en {selectedPaaYear}</span>
                          <div className={`text-lg font-black font-mono ${paaYearAudit.alertas.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {paaYearAudit.alertas.length}
                          </div>
                          <span className="text-[11px] text-slate-500">Ordenadas por gravedad</span>
                        </div>
                      </div>

                      {paaYearAudit.alertas.length > 0 && (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {paaYearAudit.alertas.map(al => (
                            <div
                              key={al.id}
                              className={`p-3 rounded-xl border text-xs ${
                                al.severidad === 'alta' ? 'bg-red-50 border-red-200 text-red-950' : 'bg-amber-50 border-amber-200 text-amber-950'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-black">{al.titulo}</span>
                                {al.urlFuente && (
                                  <a href={al.urlFuente} target="_blank" rel="noreferrer" className="text-[11px] font-bold underline">
                                    Verificar
                                  </a>
                                )}
                              </div>
                              <p className="text-slate-700 mt-0.5">{al.descripcion}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="p-3">Año</th>
                      <th className="p-3">Entidad & Descripción</th>
                      <th className="p-3">Modalidad</th>
                      <th className="p-3 text-right">Valor Estimado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paaData.items.slice(0, 40).map((it, i) => (
                      <tr key={`${it.id}-${i}`} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-black text-slate-900">{it.anio}</td>
                        <td className="p-3 max-w-md">
                          <div className="text-[11px] font-bold text-emerald-800">{it.entidad}</div>
                          <p className="text-slate-700 line-clamp-2 mt-0.5">{it.descripcion}</p>
                        </td>
                        <td className="p-3 text-slate-600">{it.modalidad}</td>
                        <td className="p-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                          {formatCOP(it.valorTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* PESTAÑA 3: LICITACIONES PÚBLICAS */}
      {activeSection === 'licitaciones' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-lg font-black text-slate-900">
                🏛️ Licitaciones Públicas Realizadas
              </h3>
              <p className="text-xs text-slate-500">
                Fuente oficial gratuita: SECOP II Procesos de Contratación (datos.gov.co/d/p6dx-8zbt)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canExportReports && tendersData && tendersData.tenders.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const rowsHtml = tendersData.tenders.map((t, i) =>
                      `<tr><td>${i + 1}</td><td>${t.fechaPublicacion}<br/>${t.estado}</td><td><strong>${t.nombreProcedimiento}</strong><br/>${t.entidad}</td><td style="text-align:right;font-weight:700">${formatCOP(t.precioBase)}</td><td><a href="${t.urlProceso}" target="_blank">SECOP</a></td></tr>`
                    ).join('');
                    openPrintablePdf(
                      `Licitaciones Públicas - ${territoryLabel}`,
                      `Fuente oficial: SECOP II Procesos de Contratación`,
                      [{ label: 'Total Licitaciones', value: String(tendersData.tenders.length) }],
                      ['#', 'Fecha / Estado', 'Entidad & Objeto', 'Precio Base', 'SECOP'],
                      rowsHtml
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
                >
                  📄 Descargar PDF
                </button>
              )}
              <a
                href="https://www.datos.gov.co/d/p6dx-8zbt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200"
            >
              <span>Ver fuente SECOP II</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            </div>
          </div>

          {loadingTenders ? (
            <div className="p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin" />
              <span>Consultando Licitaciones Públicas en SECOP II...</span>
            </div>
          ) : tendersData?.error ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <span>No se pudieron consultar las licitaciones ({tendersData.error}).</span>
              <button
                type="button"
                onClick={async () => {
                  setLoadingTenders(true);
                  const res = await fetchPublicTenders(activeTerritory);
                  setTendersData(res);
                  setLoadingTenders(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs cursor-pointer"
              >
                🔄 Reintentar
              </button>
            </div>
          ) : !tendersData || tendersData.tenders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
              No se encontraron procesos bajo modalidad de Licitación Pública en SECOP II para {territoryLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="p-3">Publicación / Estado</th>
                    <th className="p-3">Entidad & Objeto de Licitación</th>
                    <th className="p-3 text-right">Precio Base</th>
                    <th className="p-3 text-center">Proceso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tendersData.tenders.map((t, i) => (
                    <tr key={`${t.idProceso}-${i}`} className="hover:bg-slate-50">
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800">{t.fechaPublicacion}</div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {t.estado}
                        </span>
                      </td>
                      <td className="p-3 max-w-md">
                        <div className="text-[11px] font-bold text-emerald-800">{t.entidad}</div>
                        <div className="font-bold text-slate-900">{t.nombreProcedimiento}</div>
                        <p className="text-slate-600 line-clamp-2 mt-0.5">{t.descripcion}</p>
                      </td>
                      <td className="p-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                        {formatCOP(t.precioBase)}
                      </td>
                      <td className="p-3 text-center">
                        <a
                          href={t.urlProceso}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] border border-emerald-200"
                        >
                          <span>SECOP</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {/* PESTAÑA 4: CRUCE PAA (ENERO VS CIERRE: RELLENO VS TRASLADOS) */}
      {activeSection === 'cruce' && (
        <div className="bg-white rounded-3xl p-6 border border-indigo-200 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-slate-900">
                ⚖️ Comparador de PAA: Proyectos "Relleno" vs. Traslados Presupuestales
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Carga automáticamente el cruce desde <strong>SECOP II (Datos Abiertos)</strong> o sube/pega los archivos Excel de la Alcaldía (Enero Res. 005 vs. Cierre Res. 750).
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const [paaDetail, contractsSource] = await Promise.all([
                  fetchPaaDetailItems(activeTerritory),
                  auditResult ? Promise.resolve(auditResult) : fetchTerritorySecopAudit(activeTerritory)
                ]);
                if (!auditResult) setAuditResult(contractsSource);

                const paaItems = paaDetail.items || [];
                const contracts = contractsSource.contratos || [];

                setCruceEneroText(paaItems.map(i => `${i.descripcion.slice(0, 90)}; ${i.valorTotal}`).join('\n'));
                setCruceCierreText(contracts.map(c => `${c.objeto.slice(0, 90)}; ${c.valorContrato}`).join('\n'));

                const getTokens = (txt: string) =>
                  txt
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .split(/[^a-z0-9]+/)
                    .filter(w => w.length >= 5);

                const matchedContractIds = new Set<string>();
                const relleno: Array<{ nombre: string; valorInicial: number; valorFinal: number; diferencia: number; url?: string }> = [];
                const iguales: Array<{ nombre: string; valorInicial: number; url?: string }> = [];

                paaItems.forEach(item => {
                  const itemTokens = getTokens(item.descripcion);
                  const match = contracts.find(c => {
                    const cTokens = new Set(getTokens(c.objeto));
                    const overlap = itemTokens.filter(t => cTokens.has(t)).length;
                    return overlap >= 2;
                  });
                  if (match) {
                    matchedContractIds.add(match.idContrato);
                    iguales.push({
                      nombre: `[PAA ${item.anio}] ${item.descripcion.slice(0, 85)}`,
                      valorInicial: item.valorTotal || match.valorContrato,
                      url: match.urlProceso
                    });
                  } else {
                    relleno.push({
                      nombre: `[PAA ${item.anio}] ${item.descripcion.slice(0, 85)}`,
                      valorInicial: item.valorTotal,
                      valorFinal: 0,
                      diferencia: -item.valorTotal,
                      url: item.fuenteUrl
                    });
                  }
                });

                const traslados = contracts
                  .filter(c => !matchedContractIds.has(c.idContrato))
                  .slice(0, 50)
                  .map(c => ({
                    nombre: `[Contrato ${c.fechaFirma}] ${c.objeto.slice(0, 85)}`,
                    valorInicial: 0,
                    valorFinal: c.valorContrato,
                    diferencia: c.valorContrato,
                    url: c.urlProceso
                  }));

                setCruceResult({ relleno, traslados, iguales });
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer shrink-0"
            >
              <Zap className="w-4 h-4" />
              <span>Cargar cruce automático desde SECOP II</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-800">1. PAA Inicial (Enero / Res. 005)</label>
                <input
                  type="file"
                  accept=".csv,.txt,.tsv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) f.text().then(t => setCruceEneroText(t));
                  }}
                  className="text-[11px] text-slate-600"
                />
              </div>
              <textarea
                rows={5}
                value={cruceEneroText}
                onChange={(e) => setCruceEneroText(e.target.value)}
                placeholder="Pega aquí las filas de Excel o sube el CSV (Ej: Mejoramiento vía rural; 150000000)"
                className="w-full p-3 rounded-xl border border-slate-300 text-xs font-mono bg-slate-50"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-800">2. PAA Cierre / Actualización (Res. 750)</label>
                <input
                  type="file"
                  accept=".csv,.txt,.tsv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) f.text().then(t => setCruceCierreText(t));
                  }}
                  className="text-[11px] text-slate-600"
                />
              </div>
              <textarea
                rows={5}
                value={cruceCierreText}
                onChange={(e) => setCruceCierreText(e.target.value)}
                placeholder="Pega aquí las filas de cierre o sube el CSV (Ej: Dotación tecnológica; 210000000)"
                className="w-full p-3 rounded-xl border border-slate-300 text-xs font-mono bg-slate-50"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const parseRows = (raw: string) => {
                const map = new Map<string, { nombre: string; valor: number }>();
                raw.split(/\r?\n/).forEach(line => {
                  const trimmed = line.trim();
                  if (!trimmed) return;
                  const parts = trimmed.split(/[\t;]|,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
                  const nombre = (parts[0] || '').replace(/^"|"$/g, '').trim();
                  if (!nombre || nombre.toLowerCase().includes('descripcion') || nombre.toLowerCase().includes('proyecto')) return;
                  const lastPart = parts[parts.length - 1] || '0';
                  const num = parseFloat(lastPart.replace(/[^0-9.-]/g, '')) || 0;
                  const key = nombre.toLowerCase().slice(0, 80);
                  const prev = map.get(key);
                  map.set(key, { nombre, valor: (prev?.valor || 0) + num });
                });
                return map;
              };

              const mEnero = parseRows(cruceEneroText);
              const mCierre = parseRows(cruceCierreText);
              const relleno: Array<{ nombre: string; valorInicial: number; valorFinal: number; diferencia: number }> = [];
              const traslados: Array<{ nombre: string; valorInicial: number; valorFinal: number; diferencia: number }> = [];
              const iguales: Array<{ nombre: string; valorInicial: number }> = [];

              mEnero.forEach((vIni, key) => {
                const vFin = mCierre.get(key);
                if (!vFin) {
                  relleno.push({ nombre: vIni.nombre, valorInicial: vIni.valor, valorFinal: 0, diferencia: -vIni.valor });
                } else if (vFin.valor < vIni.valor) {
                  relleno.push({ nombre: vIni.nombre, valorInicial: vIni.valor, valorFinal: vFin.valor, diferencia: vFin.valor - vIni.valor });
                } else if (vFin.valor > vIni.valor) {
                  traslados.push({ nombre: vIni.nombre, valorInicial: vIni.valor, valorFinal: vFin.valor, diferencia: vFin.valor - vIni.valor });
                } else {
                  iguales.push({ nombre: vIni.nombre, valorInicial: vIni.valor });
                }
              });

              mCierre.forEach((vFin, key) => {
                if (!mEnero.has(key)) {
                  traslados.push({ nombre: vFin.nombre, valorInicial: 0, valorFinal: vFin.valor, diferencia: vFin.valor });
                }
              });

              setCruceResult({ relleno, traslados, iguales });
            }}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-md cursor-pointer"
          >
            ⚖️ Cruzar Enero vs. Cierre Ahora
          </button>

          {cruceResult && (() => {
            const totalRelleno = cruceResult.relleno.reduce((a, b) => a + b.valorInicial, 0);
            const totalTraslados = cruceResult.traslados.reduce((a, b) => a + b.valorFinal, 0);
            const totalIguales = cruceResult.iguales.reduce((a, b) => a + b.valorInicial, 0);

            const classifySector = (txt: string) => {
              const t = txt.toLowerCase();
              if (t.includes('via') || t.includes('vía') || t.includes('puente') || t.includes('obra') || t.includes('acueduct') || t.includes('alcantarill')) return 'Vías e Infraestructura';
              if (t.includes('evento') || t.includes('logist') || t.includes('alquiler') || t.includes('tarima') || t.includes('festival') || t.includes('turis')) return 'Eventos y Logística';
              if (t.includes('educa') || t.includes('escuela') || t.includes('colegio') || t.includes('estudiant') || t.includes('pantalla') || t.includes('cultur')) return 'Educación y Cultura';
              if (t.includes('salud') || t.includes('adulto mayor') || t.includes('psicosocial') || t.includes('hospital') || t.includes('aliment')) return 'Salud y Social';
              if (t.includes('agro') || t.includes('campo') || t.includes('rural') || t.includes('panela') || t.includes('campesin')) return 'Agro y Campo';
              return 'Funcionamiento y Suministros';
            };

            const sectorMap = new Map<string, number>();
            cruceResult.traslados.forEach(t => {
              const sec = classifySector(t.nombre);
              sectorMap.set(sec, (sectorMap.get(sec) || 0) + t.valorFinal);
            });
            const sectorStats = Array.from(sectorMap.entries())
              .map(([sector, monto]) => ({
                sector,
                monto,
                pct: totalTraslados > 0 ? Math.round((monto / totalTraslados) * 1000) / 10 : 0
              }))
              .sort((a, b) => b.monto - a.monto);

            const q = cruceSearch.trim().toLowerCase();
            const fRelleno = q ? cruceResult.relleno.filter(x => x.nombre.toLowerCase().includes(q)) : cruceResult.relleno;
            const fTraslados = q ? cruceResult.traslados.filter(x => x.nombre.toLowerCase().includes(q)) : cruceResult.traslados;
            const fIguales = q ? cruceResult.iguales.filter(x => x.nombre.toLowerCase().includes(q)) : cruceResult.iguales;

            return (
              <div className="space-y-4 pt-2">
                {/* Totales en dinero + Botón copiar informe */}
                <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-6 text-xs">
                    <div>
                      <span className="text-[10px] text-red-300 font-bold uppercase block">Sin Ejecutar / "Relleno"</span>
                      <span className="text-base font-black font-mono">{formatCOP(totalRelleno)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-300 font-bold uppercase block">Contratado Fuera del PAA</span>
                      <span className="text-base font-black font-mono">{formatCOP(totalTraslados)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-300 font-bold uppercase block">Ejecutado Tal Cual</span>
                      <span className="text-base font-black font-mono">{formatCOP(totalIguales)}</span>
                    </div>
                  </div>
                  {canExportReports && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const rowsHtml = [
                            ...cruceResult.relleno.slice(0, 30).map(r => `<tr><td><span class="badge-red">Sin Ejecutar / Relleno</span></td><td>${r.nombre}</td><td style="text-align:right">${formatCOP(r.valorInicial)}</td></tr>`),
                            ...cruceResult.traslados.slice(0, 30).map(t => `<tr><td><span class="badge-gray">Fuera del PAA / Nuevo</span></td><td>${t.nombre}</td><td style="text-align:right">${formatCOP(t.valorFinal)}</td></tr>`)
                          ].join('');
                          openPrintablePdf(
                            `Cruce PAA (Relleno vs. Traslados) - ${territoryLabel}`,
                            `Fuente oficial: SECOP II PAA Detalle vs. Contratos`,
                            [
                              { label: 'Sin Ejecutar ("Relleno")', value: `${cruceResult.relleno.length} (${formatCOP(totalRelleno)})`, isAlert: true },
                              { label: 'Fuera del PAA', value: `${cruceResult.traslados.length} (${formatCOP(totalTraslados)})` },
                              { label: 'Ejecutados Tal Cual', value: `${cruceResult.iguales.length} (${formatCOP(totalIguales)})` }
                            ],
                            ['Clasificación', 'Proyecto / Contrato', 'Valor COP'],
                            rowsHtml
                          );
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black cursor-pointer shrink-0 border border-slate-700"
                      >
                        📄 Descargar Reporte PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const summary = `ANALIZA ESTE CRUCE PAA EN ANTIGRAVITY (NO INVENTAR CIFRAS) - ${territoryLabel}:\n• Sin ejecutar ("Relleno"): ${cruceResult.relleno.length} ítems (${formatCOP(totalRelleno)})\n• Contratados fuera del PAA / Nuevos: ${cruceResult.traslados.length} contratos (${formatCOP(totalTraslados)})\n• Ejecutados tal cual: ${cruceResult.iguales.length} ítems (${formatCOP(totalIguales)})\n\nRedirección por Sector:\n${sectorStats.map(s => `- ${s.sector}: ${formatCOP(s.monto)} (${s.pct}%)`).join('\n')}\n\nRedacta un análisis político-técnico claro y un Derecho de Petición preguntando por estos traslados.`;
                          navigator.clipboard.writeText(summary);
                          setCruceCopied(true);
                          setTimeout(() => setCruceCopied(false), 2500);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer shrink-0"
                      >
                        {cruceCopied ? '✓ Prompt Copiado' : '⚖️ Exportar Prompt Análisis de Traslados'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Estadística por sector */}
                {sectorStats.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                    <h4 className="text-xs font-black text-slate-900 uppercase">
                      📊 ¿A qué sector se redireccionaron los contratos fuera del PAA?
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {sectorStats.map(s => (
                        <div key={s.sector} className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs space-y-1">
                          <div className="flex justify-between font-bold text-slate-800">
                            <span>{s.sector}</span>
                            <span className="text-emerald-700 font-mono">{s.pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${s.pct}%` }} />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">{formatCOP(s.monto)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Buscador rápido */}
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={cruceSearch}
                    onChange={(e) => setCruceSearch(e.target.value)}
                    placeholder="Filtrar proyectos (ej: vía, evento, escuela)..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-2">
                    <h4 className="text-xs font-black text-red-900">
                      🔴 Proyectos "Relleno" / Desfinanciados ({fRelleno.length})
                    </h4>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                      {fRelleno.length === 0 ? (
                        <p className="text-slate-500">Ninguno detectado.</p>
                      ) : fRelleno.map((r, i) => (
                        <div key={i} className="bg-white p-2.5 rounded-xl border border-red-100">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-900">{r.nombre}</span>
                            {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="text-[10px] font-bold text-emerald-700 underline shrink-0">Verificar</a>}
                          </div>
                          <div className="text-[11px] font-mono text-red-700 mt-0.5">
                            Inicial: {formatCOP(r.valorInicial)} → Cierre: {formatCOP(r.valorFinal)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
                    <h4 className="text-xs font-black text-emerald-900">
                      🟢 Proyectos Nuevos o Con Adición ({fTraslados.length})
                    </h4>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                      {fTraslados.length === 0 ? (
                        <p className="text-slate-500">Ninguno detectado.</p>
                      ) : fTraslados.map((t, i) => (
                        <div key={i} className="bg-white p-2.5 rounded-xl border border-emerald-100">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-900">{t.nombre}</span>
                            {t.url && <a href={t.url} target="_blank" rel="noreferrer" className="text-[10px] font-bold text-emerald-700 underline shrink-0">SECOP</a>}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-700 mt-0.5">
                            Inicial: {formatCOP(t.valorInicial)} → Cierre: {formatCOP(t.valorFinal)} (+{formatCOP(t.diferencia)})
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                    <h4 className="text-xs font-black text-slate-900">
                      ✅ Ejecutados Tal Cual ({fIguales.length})
                    </h4>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                      {fIguales.length === 0 ? (
                        <p className="text-slate-500">Ninguno detectado.</p>
                      ) : fIguales.map((eq, i) => (
                        <div key={i} className="bg-white p-2.5 rounded-xl border border-slate-200">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-900">{eq.nombre}</span>
                            {eq.url && <a href={eq.url} target="_blank" rel="noreferrer" className="text-[10px] font-bold text-emerald-700 underline shrink-0">SECOP</a>}
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-0.5">{formatCOP(eq.valorInicial)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
