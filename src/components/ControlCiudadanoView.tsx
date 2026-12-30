import React, { useState } from 'react';
import { TerritorySelection, TerritoryAuditResult } from '../services/openDataAudit';
import { Scale, ShieldCheck, FileText, ExternalLink, Copy, Check, Landmark, Users } from 'lucide-react';

interface ControlCiudadanoViewProps {
  activeTerritory: TerritorySelection;
  cachedAudit: TerritoryAuditResult | null;
  canExportReports?: boolean;
}

export const ControlCiudadanoView: React.FC<ControlCiudadanoViewProps> = ({
  activeTerritory,
  cachedAudit,
  canExportReports = false
}) => {
  const [copied, setCopied] = useState(false);

  const territoryName =
    activeTerritory.scope === 'nacional'
      ? 'Colombia (Nivel Nacional)'
      : activeTerritory.scope === 'departamento'
      ? `Departamento de ${activeTerritory.departamento}`
      : `Municipio de ${activeTerritory.municipio}, ${activeTerritory.departamento}`;

  const petitionText = `Señores
ALCALDÍA / SECRETARÍA DE PLANEACIÓN Y HACIENDA
${territoryName}

ASUNTO: Derecho de Petición de Información Pública (Art. 23 Constitución Política y Ley 1712 de 2014 - Transparencia)

Cordial saludo,

En ejercicio del derecho fundamental de petición y control ciudadano, solicito respetuosamente se me informe y entregue copia digital verificable de:

1. Ejecución presupuestal detallada (apropiación inicial, definitiva, compromisos y pagos) del Plan Plurianual de Inversiones (PPI) y el Plan Operativo Anual de Inversiones (POAI) vigente para ${territoryName}.
2. Copia de los decretos y acuerdos de traslados presupuestales expedidos durante la vigencia, discriminando los rubros/proyectos contracreditados (de donde salió el dinero) y los rubros/proyectos acreditados (a donde ingresó el dinero).
3. Estado actual de cumplimiento físico y financiero (en porcentaje exacto) de las metas del Plan de Desarrollo vigente.${
    cachedAudit && cachedAudit.alertas.length > 0
      ? `\n4. Aclaración sobre los ${cachedAudit.alertas.length} hallazgos/alertas observados en Datos Abiertos (SECOP II) a fecha ${cachedAudit.fechaConsulta}, incluyendo actas de liquidación o justificación técnica de adiciones/prórrogas.`
      : ''
  }

Atentamente,

[Tu Nombre Completo]
[Tu Cédula]
[Tu Correo o WhatsApp para notificación]`;

  const handleCopyPetition = () => {
    navigator.clipboard.writeText(petitionText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const entidades = [
    {
      nombre: 'Contraloría General / Departamental',
      rol: 'Control Fiscal',
      vigila: 'Vigila que el dinero público no se pierda. Investiga sobrecostos, detrimento patrimonial, obras inconclusas ("elefantes blancos") y mal manejo de regalías.',
      url: 'https://www.contraloria.gov.co/'
    },
    {
      nombre: 'Procuraduría General de la Nación',
      rol: 'Control Disciplinario',
      vigila: 'Investiga y sanciona a alcaldes y funcionarios por omisión de deberes, incumplimiento de leyes de contratación, acoso o conflicto de intereses.',
      url: 'https://www.procuraduria.gov.co/'
    },
    {
      nombre: 'Fiscalía General de la Nación',
      rol: 'Control Penal',
      vigila: 'Investiga delitos como peculado (robo de recursos), cohecho (sobornos) o celebración indebida de contratos.',
      url: 'https://www.fiscalia.gov.co/'
    },
    {
      nombre: 'Concejo Municipal y Personería',
      rol: 'Control Político y Local',
      vigila: 'El Concejo aprueba el presupuesto y cita a secretarios a rendir cuentas. La Personería recibe quejas ciudadanas en el municipio.',
      url: 'https://www.funcionpublica.gov.co/'
    }
  ];

  const portales = [
    { nombre: 'SECOP II / Datos Abiertos', desc: 'Contratos reales, montos, adiciones y contratistas', url: 'https://www.datos.gov.co/d/jbjy-vk9h' },
    { nombre: 'CHIP (Contaduría General)', desc: 'Ejecución presupuestal oficial (FUT / ingresos y gastos)', url: 'https://www.chip.gov.co/' },
    { nombre: 'TerriData (DNP)', desc: 'Indicadores oficiales de desempeño y metas municipales', url: 'https://terridata.dnp.gov.co/' },
    { nombre: 'MapaRegalías (DNP)', desc: 'Avance físico y financiero de proyectos con regalías', url: 'https://maparegalias.sgr.gov.co/' },
    { nombre: 'PACO (Anticorrupción)', desc: 'Alertas tempranas y sanciones en contratación pública', url: 'https://portal.paco.gov.co/' }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 animate-fadeIn">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-extrabold mb-2">
          <Scale className="w-3.5 h-3.5 text-emerald-600" />
          <span>Control y Veeduría Ciudadana • {territoryName}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
          ¿Ante quién responden las alcaldías?
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
          Conoce las entidades encargadas de vigilar cada peso público y utiliza las fuentes oficiales o el formato de Derecho de Petición para exigir cuentas con datos reales.
        </p>
      </div>

      {/* Entidades de Control */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {entidades.map((ent, idx) => (
          <div key={idx} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-slate-100 text-slate-800">{ent.rol}</span>
              <a
                href={ent.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
              >
                <span>Ir al portal</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-600" />
              <span>{ent.nombre}</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">{ent.vigila}</p>
          </div>
        ))}
      </div>

      {/* Portales Oficiales Gratuitos */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <span>Fuentes Públicas Oficiales para Verificar Cualquier Dato</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {portales.map((p, i) => (
            <a
              key={i}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="p-4 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 transition-all space-y-1 block"
            >
              <div className="font-bold text-xs text-slate-900 flex items-center justify-between">
                <span>{p.nombre}</span>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <p className="text-[11px] text-slate-600">{p.desc}</p>
            </a>
          ))}
        </div>
      </div>

      {/* Generador de Derecho de Petición */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-600" />
              <span>Derecho de Petición Listo para {territoryName}</span>
            </h3>
            <p className="text-xs text-slate-500">
              Cópialo y radícalo en la ventanilla o correo oficial de la alcaldía (tienen 10 días hábiles para responder documentos públicos).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canExportReports && (
              <button
                type="button"
                onClick={() => {
                  const p = `REDACTA UN DERECHO DE PETICIÓN A LA MEDIDA EN ANTIGRAVITY (Ley 1712/2014 y Art. 23 Constitución) PARA ${territoryName}:\n` +
                    (cachedAudit ? `Total Contratos: ${cachedAudit.totalContratos} | Dinero en Alertas: $${cachedAudit.totalDineroEnAlertasCop.toLocaleString('es-CO')} (${cachedAudit.contratosConAlerta} alertas).\nPrincipales alertas:\n${cachedAudit.alertas.slice(0, 10).map((a, i) => `${i + 1}. ${a.titulo}: ${a.descripcion} (${a.urlFuente || ''})`).join('\n')}` : 'Sin auditoría cargada aún.');
                  navigator.clipboard.writeText(p);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
              >
                ⚖️ Exportar Prompt Petición a Medida (0777)
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPetition}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copiado' : 'Copiar Derecho de Petición'}</span>
            </button>
          </div>
        </div>

        <pre className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
          {petitionText}
        </pre>
      </div>
    </div>
  );
};
