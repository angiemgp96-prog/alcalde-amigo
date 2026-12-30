// Servicio de Auditoría Real conectado a Datos Abiertos Colombia (datos.gov.co)
// Fuentes oficiales gratuitas: DIVIPOLA (gdxc-w37w) y SECOP II Contratos (jbjy-vk9h)
// REGLA ESTRICTA: Cero datos inventados. Todo cálculo es determinista sobre registros reales.

export interface TerritorySelection {
  scope: 'municipio' | 'departamento' | 'nacional';
  departamento: string;
  municipio: string;
  codigoDane?: string;
}

export interface DivipolaMunicipio {
  departamento: string;
  municipio: string;
  codigoDane: string;
}

export interface SecopContract {
  idContrato: string;
  entidad: string;
  departamento: string;
  ciudad: string;
  objeto: string;
  estado: string;
  modalidad: string;
  valorContrato: number;
  valorPagado: number | null;
  valorPendiente: number | null;
  fechaFirma: string;
  fechaFin: string;
  contratista: string;
  documentoContratista: string;
  supervisor?: string;
  urlProceso: string;
  esAdicionOReajuste: boolean;
}

export interface AuditAlert {
  id: string;
  severidad: 'alta' | 'media' | 'info';
  titulo: string;
  descripcion: string;
  contratoId?: string;
  urlFuente?: string;
}

export interface TerritoryAuditResult {
  territory: TerritorySelection;
  fechaConsulta: string;
  fuenteOficial: string;
  totalContratos: number;
  totalContratadoCop: number;
  totalPagadoCop: number | null;
  porcentajeEjecucionFinanciera: number | null;
  contratosActivos: number;
  contratosTerminados: number;
  contratosConAlerta: number;
  totalDineroEnAlertasCop: number;
  topContratistas: Array<{ nombre: string; contratos: number; montoTotal: number }>;
  alertas: AuditAlert[];
  contratos: SecopContract[];
  error?: string;
}

// Municipios destacados iniciales + respaldo instantáneo
export const FEATURED_MUNICIPIOS: DivipolaMunicipio[] = [
  { departamento: 'Cundinamarca', municipio: 'Guaduas', codigoDane: '25320' },
  { departamento: 'Cundinamarca', municipio: 'Caparrapí', codigoDane: '25148' },
  { departamento: 'Cundinamarca', municipio: 'Villeta', codigoDane: '25875' },
  { departamento: 'Cundinamarca', municipio: 'Honda', codigoDane: '73349' },
  { departamento: 'Cundinamarca', municipio: 'Facatativá', codigoDane: '25269' },
  { departamento: 'Cundinamarca', municipio: 'Chía', codigoDane: '25175' },
  { departamento: 'Cundinamarca', municipio: 'Fusagasugá', codigoDane: '25290' },
  { departamento: 'Cundinamarca', municipio: 'Girardot', codigoDane: '25307' },
  { departamento: 'Cundinamarca', municipio: 'Zipaquirá', codigoDane: '25899' },
  { departamento: 'Bogotá D.C.', municipio: 'Bogotá D.C.', codigoDane: '11001' },
  { departamento: 'Antioquia', municipio: 'Medellín', codigoDane: '05001' },
  { departamento: 'Valle del Cauca', municipio: 'Cali', codigoDane: '76001' }
];

const DIVIPOLA_CACHE_KEY = 'alcalde_amigo_divipola_cache';

/**
 * Descarga el listado oficial de municipios y departamentos de Colombia desde datos.gov.co (DIVIPOLA).
 */
export async function fetchColombiaDivipola(): Promise<DivipolaMunicipio[]> {
  try {
    const cached = localStorage.getItem(DIVIPOLA_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 50) {
        return parsed;
      }
    }
  } catch {
    // Ignorar error de cache
  }

  try {
    const url = 'https://www.datos.gov.co/resource/gdxc-w37w.json?$select=dpto,nom_mpio,cod_mpio&$limit=1200&$order=dpto,nom_mpio';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const mapped: DivipolaMunicipio[] = data
        .filter((r: any) => r.dpto && r.nom_mpio)
        .map((r: any) => ({
          departamento: formatTitleCase(String(r.dpto)),
          municipio: formatTitleCase(String(r.nom_mpio)),
          codigoDane: String(r.cod_mpio || '')
        }));
      try {
        localStorage.setItem(DIVIPOLA_CACHE_KEY, JSON.stringify(mapped));
      } catch {
        // Ignorar cuota de storage
      }
      return mapped;
    }
  } catch (err) {
    console.warn('No se pudo cargar DIVIPOLA en línea, usando lista base:', err);
  }

  return FEATURED_MUNICIPIOS;
}

function formatTitleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map(w => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
    .join(' ')
    .trim();
}

function normalizeForSoql(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/'/g, "''")
    .trim();
}

function parseNumeric(val: any): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function isPublicOrCommunityEntity(name: string): boolean {
  const n = normalizeForSoql(name);
  return (
    n.includes('MUNICIPIO') ||
    n.includes('ALCALDIA') ||
    n.includes('DEPARTAMENTO') ||
    n.includes('GOBERNACION') ||
    n.includes('HOSPITAL') ||
    n.startsWith('ESE ') ||
    n.includes(' E.S.E') ||
    n.includes('MINISTERIO') ||
    n.includes('INSTITUTO') ||
    n.includes('SECRETARIA') ||
    n.includes('JUNTA DE ACCION COMUNAL') ||
    n.startsWith('JAC ') ||
    n.includes(' JAC ') ||
    n.includes('ICCU') ||
    n.includes('IDACO') ||
    n.includes('INVIAS') ||
    n.includes('SENA') ||
    n.includes('ICBF')
  );
}

async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url);
    if (res.ok) return res;
    if ((res.status === 503 || res.status === 429) && i < retries) {
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
      continue;
    }
    return res;
  }
  throw new Error('Error de red al consultar Datos Abiertos');
}

/**
 * Consulta contratos reales en SECOP II (datos.gov.co/resource/jbjy-vk9h.json)
 * según el alcance territorial (municipio, departamento o nacional).
 */
export async function fetchTerritorySecopAudit(territory: TerritorySelection): Promise<TerritoryAuditResult> {
  const fechaConsulta = new Date().toLocaleString('es-CO');
  const baseUrl = 'https://www.datos.gov.co/resource/jbjy-vk9h.json';

  const periodStartWhere = `fecha_de_firma >= '2024-01-01T00:00:00'`;
  let queryUrl = '';
  if (territory.scope === 'municipio') {
    const qTerm = normalizeForSoql(territory.municipio);
    const nitFilter = qTerm === 'CAPARRAPI' ? ` AND nit_entidad = '899999710'` : '';
    queryUrl = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(periodStartWhere + nitFilter)}&$order=fecha_de_firma DESC&$limit=5000`;
  } else if (territory.scope === 'departamento') {
    const qTerm = normalizeForSoql(territory.departamento);
    queryUrl = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(periodStartWhere)}&$order=fecha_de_firma DESC&$limit=5000`;
  } else {
    queryUrl = `${baseUrl}?$where=${encodeURIComponent(`${periodStartWhere} AND valor_del_contrato > 0`)}&$order=fecha_de_firma DESC&$limit=5000`;
  }

  try {
    const res = await fetchWithRetry(queryUrl);
    if (!res.ok) {
      throw new Error(`La API de Datos Abiertos respondió con código ${res.status}`);
    }
    const rows = await res.json();
    if (!Array.isArray(rows)) {
      throw new Error('Formato inesperado en respuesta de Datos Abiertos');
    }

    const contratos: SecopContract[] = rows.map((r: any, idx: number) => {
      const valorContrato = parseNumeric(r.valor_del_contrato);
      const valorPagadoRaw = r.valor_pagado !== undefined && r.valor_pagado !== null ? parseNumeric(r.valor_pagado) : null;
      const valorPendienteRaw = r.valor_pendiente_de_pago !== undefined && r.valor_pendiente_de_pago !== null ? parseNumeric(r.valor_pendiente_de_pago) : null;
      const objeto = String(r.objeto_del_contrato || r.descripcion_del_proceso || 'Sin objeto registrado');
      const estado = String(r.estado_contrato || 'No especificado');
      const urlRaw = r.urlproceso?.url || r.urlproceso || '';
      const idContrato = String(r.id_contrato || r.referencia_del_contrato || `SECOP-${idx + 1}`);

      const esAdicion =
        objeto.toLowerCase().includes('adicion') ||
        objeto.toLowerCase().includes('adición') ||
        objeto.toLowerCase().includes('prorroga') ||
        objeto.toLowerCase().includes('prórroga');

      return {
        idContrato,
        entidad: String(r.nombre_entidad || 'Entidad no especificada'),
        departamento: String(r.departamento || territory.departamento || ''),
        ciudad: String(r.ciudad || territory.municipio || ''),
        objeto,
        estado,
        modalidad: String(r.modalidad_de_contratacion || 'No especificada'),
        valorContrato,
        valorPagado: valorPagadoRaw,
        valorPendiente: valorPendienteRaw,
        fechaFirma: r.fecha_de_firma ? String(r.fecha_de_firma).substring(0, 10) : 'Sin fecha',
        fechaFin: r.fecha_de_fin_del_contrato ? String(r.fecha_de_fin_del_contrato).substring(0, 10) : 'Sin fecha',
        contratista: String(r.proveedor_adjudicado || 'No especificado'),
        documentoContratista: String(r.documento_proveedor || ''),
        supervisor: String(r.nombre_supervisor || 'No reportado en SECOP II'),
        urlProceso: typeof urlRaw === 'string' && urlRaw.startsWith('http')
          ? urlRaw
          : `https://www.datos.gov.co/d/jbjy-vk9h`,
        esAdicionOReajuste: esAdicion
      };
    });

    const totalContratadoCop = contratos.reduce((acc, c) => acc + c.valorContrato, 0);
    const contratosConPago = contratos.filter(c => c.valorPagado !== null);
    const totalPagadoCop = contratosConPago.length > 0
      ? contratosConPago.reduce((acc, c) => acc + (c.valorPagado || 0), 0)
      : null;

    const porcentajeEjecucionFinanciera =
      totalPagadoCop !== null && totalContratadoCop > 0
        ? Math.min(100, Math.round((totalPagadoCop / totalContratadoCop) * 1000) / 10)
        : null;

    const contratosActivos = contratos.filter(c =>
      c.estado.toLowerCase().includes('ejecuci') || c.estado.toLowerCase().includes('activo')
    ).length;

    const contratosTerminados = contratos.filter(c =>
      c.estado.toLowerCase().includes('terminado') || c.estado.toLowerCase().includes('liquidado') || c.estado.toLowerCase().includes('cerrado')
    ).length;

    // Concentración de contratistas (cálculo exacto)
    const contractorMap = new Map<string, { contratos: number; montoTotal: number }>();
    contratos.forEach(c => {
      const key = c.contratista || 'No especificado';
      const prev = contractorMap.get(key) || { contratos: 0, montoTotal: 0 };
      contractorMap.set(key, {
        contratos: prev.contratos + 1,
        montoTotal: prev.montoTotal + c.valorContrato
      });
    });

    const topContratistas = Array.from(contractorMap.entries())
      .map(([nombre, data]) => ({ nombre, ...data }))
      .filter(tc => tc.nombre !== 'No especificado' && !isPublicOrCommunityEntity(tc.nombre))
      .sort((a, b) => b.contratos - a.contratos || b.montoTotal - a.montoTotal)
      .slice(0, 5);

    // Detector determinista de alertas ("qué está raro o embolatado") ordenado de mayor a menor gravedad
    const alertasScored: Array<{ score: number; alert: AuditAlert }> = [];
    const todayMs = Date.now();
    const todayIso = new Date(todayMs).toISOString().substring(0, 10);

    contratos.forEach(c => {
      // 1. GRAVE: Sobrepago detectado (pagado > contratado + $10.000 para evitar falsas alarmas de centavos)
      if (c.valorPagado !== null && c.valorContrato > 0 && c.valorPagado > c.valorContrato + 10000) {
        alertasScored.push({
          score: 100,
          alert: {
            id: `overpay-${c.idContrato}`,
            severidad: 'alta',
            titulo: '🚨 Alerta Grave: Pago superior al valor del contrato',
            descripcion: `Se reporta pagado $${c.valorPagado.toLocaleString('es-CO')} COP sobre un contrato de $${c.valorContrato.toLocaleString('es-CO')} COP (${c.contratista}).`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }

      // 2. GRAVE: Contratación Directa ("a dedo") de alto valor (>= $50M)
      if (
        c.modalidad.toLowerCase().includes('directa') &&
        c.valorContrato >= 50000000 &&
        !isPublicOrCommunityEntity(c.contratista)
      ) {
        alertasScored.push({
          score: 90,
          alert: {
            id: `direct-${c.idContrato}`,
            severidad: 'alta',
            titulo: '🚨 Contratación Directa ("a dedo") de alto monto',
            descripcion: `${c.entidad} asignó directamente $${c.valorContrato.toLocaleString('es-CO')} COP a ${c.contratista} sin licitación abierta.`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }

      // 3. Vencido en ejecución: se ordena según días de retraso (más días = más arriba; pocos días = de último)
      if (
        c.fechaFin !== 'Sin fecha' &&
        c.fechaFin < todayIso &&
        c.estado.toLowerCase().includes('ejecuci')
      ) {
        const endMs = Date.parse(c.fechaFin);
        const daysLate = isNaN(endMs) ? 1 : Math.max(1, Math.floor((todayMs - endMs) / (1000 * 60 * 60 * 24)));
        const isSevere = daysLate > 30;
        const isMinor = daysLate <= 7;
        alertasScored.push({
          score: isSevere ? 85 + Math.min(10, daysLate / 30) : isMinor ? 10 + daysLate : 50 + daysLate,
          alert: {
            id: `venc-${c.idContrato}`,
            severidad: isSevere ? 'alta' : isMinor ? 'info' : 'media',
            titulo: isSevere
              ? `🚨 Contrato vencido hace ${daysLate} días sin cerrar`
              : isMinor
              ? `Desfase menor (${daysLate} días) aún en "Ejecución"`
              : `Contrato vencido hace ${daysLate} días aún en "Ejecución"`,
            descripcion: `Fecha fin reportada: ${c.fechaFin} (${daysLate} días vencido), pero sigue figurando en ejecución (${c.contratista}).`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }

      // 4. MEDIA: Adición o prórroga
      if (c.esAdicionOReajuste) {
        alertasScored.push({
          score: 60,
          alert: {
            id: `add-${c.idContrato}`,
            severidad: 'media',
            titulo: 'Contrato con Adición o Prórroga detectada',
            descripcion: `${c.entidad} registró adición/prórroga en "${c.objeto.substring(0, 90)}..." por $${c.valorContrato.toLocaleString('es-CO')} COP.`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }
    });

    topContratistas.forEach(tc => {
      if (tc.contratos >= 3 && tc.nombre !== 'No especificado' && !isPublicOrCommunityEntity(tc.nombre)) {
        alertasScored.push({
          score: 75 + tc.contratos,
          alert: {
            id: `conc-${tc.nombre}`,
            severidad: 'alta',
            titulo: `Concentración de contratación (${tc.contratos} contratos)`,
            descripcion: `El contratista "${tc.nombre}" acumula ${tc.contratos} contratos en esta muestra por $${tc.montoTotal.toLocaleString('es-CO')} COP.`,
            urlFuente: 'https://www.datos.gov.co/d/jbjy-vk9h'
          }
        });
      }
    });

    const alertas = alertasScored
      .sort((a, b) => b.score - a.score)
      .map(x => x.alert);

    const alertedIds = new Set(alertas.map(a => a.contratoId).filter(Boolean));
    const totalDineroEnAlertasCop = contratos
      .filter(c => alertedIds.has(c.idContrato))
      .reduce((acc, c) => acc + c.valorContrato, 0);

    return {
      territory,
      fechaConsulta,
      fuenteOficial: 'Datos Abiertos Colombia - SECOP II (datos.gov.co/d/jbjy-vk9h)',
      totalContratos: contratos.length,
      totalContratadoCop,
      totalPagadoCop,
      porcentajeEjecucionFinanciera,
      contratosActivos,
      contratosTerminados,
      contratosConAlerta: alertas.length,
      totalDineroEnAlertasCop,
      topContratistas,
      alertas,
      contratos
    };
  } catch (err: any) {
    return {
      territory,
      fechaConsulta,
      fuenteOficial: 'Datos Abiertos Colombia - SECOP II (datos.gov.co/d/jbjy-vk9h)',
      totalContratos: 0,
      totalContratadoCop: 0,
      totalPagadoCop: null,
      porcentajeEjecucionFinanciera: null,
      contratosActivos: 0,
      contratosTerminados: 0,
      contratosConAlerta: 0,
      totalDineroEnAlertasCop: 0,
      topContratistas: [],
      alertas: [],
      contratos: [],
      error: err?.message || 'No fue posible consultar Datos Abiertos en este momento.'
    };
  }
}


export interface PaaItem {
  id: string;
  anio: string;
  entidad: string;
  descripcion: string;
  valorTotal: number;
  modalidad: string;
  fechaEstimada: string;
  fuenteUrl: string;
}

export interface PaaYearSummary {
  anio: string;
  cantidad: number;
  totalPlaneadoCop: number;
}

export interface PublicTenderItem {
  idProceso: string;
  entidad: string;
  nombreProcedimiento: string;
  descripcion: string;
  modalidad: string;
  estado: string;
  precioBase: number;
  fechaPublicacion: string;
  urlProceso: string;
}

/**
 * Consulta el Plan Anual de Adquisiciones (PAA) de los últimos 7 años en Datos Abiertos (SECOP II - b6m4-qgqv.json)
 */
export async function fetchPaaLast7Years(territory: TerritorySelection): Promise<{
  items: PaaItem[];
  resumenPorAnio: PaaYearSummary[];
  error?: string;
}> {
  const currentYear = new Date().getFullYear();
  const minYear = currentYear - 7;
  const baseUrl = 'https://www.datos.gov.co/resource/b6m4-qgqv.json';

  let url = '';
  if (territory.scope === 'municipio') {
    const qTerm = normalizeForSoql(territory.municipio);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(`anno >= '${minYear}'`)}&$order=anno DESC&$limit=100`;
  } else if (territory.scope === 'departamento') {
    const qTerm = normalizeForSoql(territory.departamento);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(`anno >= '${minYear}'`)}&$order=anno DESC&$limit=100`;
  } else {
    url = `${baseUrl}?$where=${encodeURIComponent(`anno >= '${minYear}'`)}&$order=anno DESC&$limit=100`;
  }

  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Formato inesperado');

    const items: PaaItem[] = rows.map((r: any, idx: number) => ({
      id: String(r.id_plan_anual_de_adquisiciones || r.identificador_unico || `PAA-${idx}`),
      anio: String(r.anno || 'N/D'),
      entidad: String(r.nombre_entidad || 'Entidad no especificada'),
      descripcion: String(r.perspectiva_estrategica || r.mision_vision || `Plan Anual de Adquisiciones (${r.estado || 'Vigente'})`),
      valorTotal: parseNumeric(r.valor_presupuesto_general || r.presupuesto_menor_cuantia),
      modalidad: String(r.estado || 'PAA SECOP II'),
      fechaEstimada: String(r.fecha_de_publicacion || r.fecha_de_creacion || 'N/D').substring(0, 10),
      fuenteUrl: 'https://www.datos.gov.co/d/b6m4-qgqv'
    }));

    const yearMap = new Map<string, { cantidad: number; totalPlaneadoCop: number }>();
    items.forEach(it => {
      const prev = yearMap.get(it.anio) || { cantidad: 0, totalPlaneadoCop: 0 };
      yearMap.set(it.anio, {
        cantidad: prev.cantidad + 1,
        totalPlaneadoCop: prev.totalPlaneadoCop + it.valorTotal
      });
    });

    const resumenPorAnio: PaaYearSummary[] = Array.from(yearMap.entries())
      .map(([anio, d]) => ({ anio, ...d }))
      .sort((a, b) => b.anio.localeCompare(a.anio));

    return { items, resumenPorAnio };
  } catch (err: any) {
    return { items: [], resumenPorAnio: [], error: err?.message || 'Error consultando PAA en Datos Abiertos' };
  }
}

/**
 * Consulta Licitaciones Públicas reales en SECOP II Procesos de Contratación (p6dx-8zbt.json)
 */
export async function fetchPublicTenders(territory: TerritorySelection): Promise<{
  tenders: PublicTenderItem[];
  error?: string;
}> {
  const baseUrl = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
  let url = '';
  const whereModalidad = `upper(modalidad_de_contratacion) like '%LICITACI%'`;
  if (territory.scope === 'municipio') {
    const qTerm = normalizeForSoql(territory.municipio);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(whereModalidad)}&$order=fecha_de_publicacion_del DESC&$limit=60`;
  } else if (territory.scope === 'departamento') {
    const qTerm = normalizeForSoql(territory.departamento);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(whereModalidad)}&$order=fecha_de_publicacion_del DESC&$limit=60`;
  } else {
    url = `${baseUrl}?$where=${encodeURIComponent(whereModalidad)}&$order=fecha_de_publicacion_del DESC&$limit=60`;
  }

  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Formato inesperado');

    const tenders: PublicTenderItem[] = rows.map((r: any, idx: number) => {
      const urlRaw = r.urlproceso?.url || r.urlproceso || '';
      return {
        idProceso: String(r.id_del_proceso || r.referencia_del_proceso || `LIC-${idx}`),
        entidad: String(r.entidad || 'Entidad no especificada'),
        nombreProcedimiento: String(r.nombre_del_procedimiento || 'Licitación Pública'),
        descripcion: String(r.descripci_n_del_procedimiento || r.nombre_del_procedimiento || 'Sin descripción'),
        modalidad: String(r.modalidad_de_contratacion || 'Licitación Pública'),
        estado: String(r.estado_del_procedimiento || r.estado_resumen || 'No especificado'),
        precioBase: parseNumeric(r.precio_base),
        fechaPublicacion: r.fecha_de_publicacion_del ? String(r.fecha_de_publicacion_del).substring(0, 10) : 'Sin fecha',
        urlProceso: typeof urlRaw === 'string' && urlRaw.startsWith('http')
          ? urlRaw
          : 'https://www.datos.gov.co/d/p6dx-8zbt'
      };
    });

    return { tenders };
  } catch (err: any) {
    return { tenders: [], error: err?.message || 'Error consultando Licitaciones Públicas en Datos Abiertos' };
  }
}


/**
 * Consulta contratos y alertas por gravedad de un año específico en SECOP II (jbjy-vk9h.json)
 */
export async function fetchSecopAuditByYear(
  territory: TerritorySelection,
  year: string
): Promise<TerritoryAuditResult> {
  const fechaConsulta = new Date().toLocaleString('es-CO');
  const baseUrl = 'https://www.datos.gov.co/resource/jbjy-vk9h.json';
  const yearWhere = `fecha_de_firma >= '${year}-01-01T00:00:00' AND fecha_de_firma <= '${year}-12-31T23:59:59'`;

  let queryUrl = '';
  if (territory.scope === 'municipio') {
    const qTerm = normalizeForSoql(territory.municipio);
    queryUrl = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(yearWhere)}&$order=fecha_de_firma DESC&$limit=5000`;
  } else if (territory.scope === 'departamento') {
    const qTerm = normalizeForSoql(territory.departamento);
    queryUrl = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$where=${encodeURIComponent(yearWhere)}&$order=fecha_de_firma DESC&$limit=5000`;
  } else {
    queryUrl = `${baseUrl}?$where=${encodeURIComponent(yearWhere)}&$order=fecha_de_firma DESC&$limit=5000`;
  }

  try {
    const res = await fetchWithRetry(queryUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Formato inesperado');

    const contratos: SecopContract[] = rows.map((r: any, idx: number) => {
      const valorContrato = parseNumeric(r.valor_del_contrato);
      const valorPagadoRaw = r.valor_pagado !== undefined && r.valor_pagado !== null ? parseNumeric(r.valor_pagado) : null;
      const valorPendienteRaw = r.valor_pendiente_de_pago !== undefined && r.valor_pendiente_de_pago !== null ? parseNumeric(r.valor_pendiente_de_pago) : null;
      const objeto = String(r.objeto_del_contrato || r.descripcion_del_proceso || 'Sin objeto registrado');
      const estado = String(r.estado_contrato || 'No especificado');
      const urlRaw = r.urlproceso?.url || r.urlproceso || '';
      const idContrato = String(r.id_contrato || r.referencia_del_contrato || `SECOP-${year}-${idx + 1}`);
      const esAdicion =
        objeto.toLowerCase().includes('adicion') ||
        objeto.toLowerCase().includes('adición') ||
        objeto.toLowerCase().includes('prorroga') ||
        objeto.toLowerCase().includes('prórroga');

      return {
        idContrato,
        entidad: String(r.nombre_entidad || 'Entidad no especificada'),
        departamento: String(r.departamento || territory.departamento || ''),
        ciudad: String(r.ciudad || territory.municipio || ''),
        objeto,
        estado,
        modalidad: String(r.modalidad_de_contratacion || 'No especificada'),
        valorContrato,
        valorPagado: valorPagadoRaw,
        valorPendiente: valorPendienteRaw,
        fechaFirma: r.fecha_de_firma ? String(r.fecha_de_firma).substring(0, 10) : 'Sin fecha',
        fechaFin: r.fecha_de_fin_del_contrato ? String(r.fecha_de_fin_del_contrato).substring(0, 10) : 'Sin fecha',
        contratista: String(r.proveedor_adjudicado || 'No especificado'),
        documentoContratista: String(r.documento_proveedor || ''),
        supervisor: String(r.nombre_supervisor || 'No reportado en SECOP II'),
        urlProceso: typeof urlRaw === 'string' && urlRaw.startsWith('http')
          ? urlRaw
          : `https://www.datos.gov.co/d/jbjy-vk9h`,
        esAdicionOReajuste: esAdicion
      };
    });

    const totalContratadoCop = contratos.reduce((acc, c) => acc + c.valorContrato, 0);
    const contratosConPago = contratos.filter(c => c.valorPagado !== null);
    const totalPagadoCop = contratosConPago.length > 0
      ? contratosConPago.reduce((acc, c) => acc + (c.valorPagado || 0), 0)
      : null;
    const porcentajeEjecucionFinanciera =
      totalPagadoCop !== null && totalContratadoCop > 0
        ? Math.min(100, Math.round((totalPagadoCop / totalContratadoCop) * 1000) / 10)
        : null;

    const todayMs = Date.now();
    const todayIso = new Date(todayMs).toISOString().substring(0, 10);
    const alertasScored: Array<{ score: number; alert: AuditAlert }> = [];

    contratos.forEach(c => {
      if (c.valorPagado !== null && c.valorContrato > 0 && c.valorPagado > c.valorContrato) {
        alertasScored.push({
          score: 100,
          alert: {
            id: `overpay-${c.idContrato}`,
            severidad: 'alta',
            titulo: '🚨 Alerta Grave: Pago superior al valor del contrato',
            descripcion: `Pagado $${c.valorPagado.toLocaleString('es-CO')} COP sobre contrato de $${c.valorContrato.toLocaleString('es-CO')} COP (${c.contratista}).`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }
      if (
        c.modalidad.toLowerCase().includes('directa') &&
        c.valorContrato >= 50000000 &&
        !isPublicOrCommunityEntity(c.contratista)
      ) {
        alertasScored.push({
          score: 90,
          alert: {
            id: `direct-${c.idContrato}`,
            severidad: 'alta',
            titulo: '🚨 Contratación Directa ("a dedo") de alto monto',
            descripcion: `${c.entidad} asignó directamente $${c.valorContrato.toLocaleString('es-CO')} COP a ${c.contratista}.`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }
      if (c.fechaFin !== 'Sin fecha' && c.fechaFin < todayIso && c.estado.toLowerCase().includes('ejecuci')) {
        const endMs = Date.parse(c.fechaFin);
        const daysLate = isNaN(endMs) ? 1 : Math.max(1, Math.floor((todayMs - endMs) / (1000 * 60 * 60 * 24)));
        const isSevere = daysLate > 30;
        const isMinor = daysLate <= 7;
        alertasScored.push({
          score: isSevere ? 85 + Math.min(10, daysLate / 30) : isMinor ? 10 + daysLate : 50 + daysLate,
          alert: {
            id: `venc-${c.idContrato}`,
            severidad: isSevere ? 'alta' : isMinor ? 'info' : 'media',
            titulo: isSevere
              ? `🚨 Contrato vencido hace ${daysLate} días sin cerrar`
              : isMinor
              ? `Desfase menor (${daysLate} días) aún en "Ejecución"`
              : `Contrato vencido hace ${daysLate} días aún en "Ejecución"`,
            descripcion: `Fecha fin: ${c.fechaFin} (${daysLate} días vencido), sigue en ejecución (${c.contratista}).`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }
      if (c.esAdicionOReajuste) {
        alertasScored.push({
          score: 60,
          alert: {
            id: `add-${c.idContrato}`,
            severidad: 'media',
            titulo: 'Contrato con Adición o Prórroga detectada',
            descripcion: `${c.entidad} registró adición/prórroga por $${c.valorContrato.toLocaleString('es-CO')} COP.`,
            contratoId: c.idContrato,
            urlFuente: c.urlProceso
          }
        });
      }
    });

    const alertas = alertasScored.sort((a, b) => b.score - a.score).map(x => x.alert);
    const alertedIds = new Set(alertas.map(a => a.contratoId).filter(Boolean));
    const totalDineroEnAlertasCop = contratos
      .filter(c => alertedIds.has(c.idContrato))
      .reduce((acc, c) => acc + c.valorContrato, 0);

    return {
      territory,
      fechaConsulta,
      fuenteOficial: `Datos Abiertos Colombia - SECOP II Año ${year} (datos.gov.co/d/jbjy-vk9h)`,
      totalContratos: contratos.length,
      totalContratadoCop,
      totalPagadoCop,
      porcentajeEjecucionFinanciera,
      contratosActivos: contratos.filter(c => c.estado.toLowerCase().includes('ejecuci')).length,
      contratosTerminados: contratos.filter(c => c.estado.toLowerCase().includes('terminado') || c.estado.toLowerCase().includes('liquidado')).length,
      contratosConAlerta: alertas.length,
      totalDineroEnAlertasCop,
      topContratistas: [],
      alertas,
      contratos
    };
  } catch (err: any) {
    return {
      territory,
      fechaConsulta,
      fuenteOficial: `Datos Abiertos Colombia - SECOP II Año ${year}`,
      totalContratos: 0,
      totalContratadoCop: 0,
      totalPagadoCop: null,
      porcentajeEjecucionFinanciera: null,
      contratosActivos: 0,
      contratosTerminados: 0,
      contratosConAlerta: 0,
      totalDineroEnAlertasCop: 0,
      topContratistas: [],
      alertas: [],
      contratos: [],
      error: err?.message || `No se pudo consultar el año ${year}`
    };
  }
}


/**
 * Consulta el detalle ítem por ítem del Plan Anual de Adquisiciones en SECOP II (9sue-ezhx.json)
 */
export async function fetchPaaDetailItems(territory: TerritorySelection): Promise<{
  items: PaaItem[];
  error?: string;
}> {
  const baseUrl = 'https://www.datos.gov.co/resource/9sue-ezhx.json';
  let url = '';
  if (territory.scope === 'municipio') {
    const qTerm = normalizeForSoql(territory.municipio);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$limit=300`;
  } else if (territory.scope === 'departamento') {
    const qTerm = normalizeForSoql(territory.departamento);
    url = `${baseUrl}?$q=${encodeURIComponent(qTerm)}&$limit=300`;
  } else {
    url = `${baseUrl}?$limit=300`;
  }

  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Formato inesperado');

    const items: PaaItem[] = rows.map((r: any, idx: number) => {
      const desc = String(r.descripcion || r.nombre_del_proyecto || r.objeto || 'Sin descripción');
      const fecha = String(r.fecha_estimada_de_inicio_de_proceso || r.fecha_de_publicacion || '');
      const anioMatch = fecha.match(/\b(20\d{2})\b/);
      return {
        id: String(r.id_paa || r.codigo_unspsc || `PAA-DET-${idx}`),
        anio: String(r.anno || (anioMatch ? anioMatch[1] : 'N/D')),
        entidad: String(r.nombre_entidad || r.entidad || 'Entidad'),
        descripcion: desc,
        valorTotal: parseNumeric(r.valor_total_estimado || r.valor_estimado || r.valor_en_la_vigencia_actual),
        modalidad: String(r.modalidad_de_seleccion || 'SECOP II PAA'),
        fechaEstimada: fecha ? fecha.substring(0, 10) : 'N/D',
        fuenteUrl: 'https://www.datos.gov.co/d/9sue-ezhx'
      };
    });

    return { items };
  } catch (err: any) {
    return { items: [], error: err?.message || 'No se pudo consultar el detalle PAA (9sue-ezhx)' };
  }
}
