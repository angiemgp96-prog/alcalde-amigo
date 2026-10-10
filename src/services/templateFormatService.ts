/**
 * templateFormatService.ts
 * Generador de Formatos Oficiales y Minutas Descargables para Trámites y Requerimientos de Terreno.
 * Proporciona a los municipios, rectores, JAC y proponentes las minutas exactas (.docx) listas para
 * diligenciar, firmar y cargar en la plataforma sin saturar la base de datos.
 */

import { generateOfficialDocxBlob } from './docExportService';
import { ProyectoMgaEstructurado } from '../types';

export async function generateTemplateFormatDocx(
  tramiteOTitulo: string,
  proyecto: ProyectoMgaEstructurado,
  munNombre: string = 'Caparrapí'
): Promise<{ blob: Blob; nombreArchivo: string }> {
  const munUpper = munNombre.toUpperCase();
  const veredas = proyecto.veredas_impactadas?.join(', ') || 'Zona Rural Municipal';
  const tNorm = tramiteOTitulo.toLowerCase();

  let tituloDoc = `MINUTA OFICIAL: ${tramiteOTitulo.toUpperCase()}`;
  let subtitulo = `FORMATO INSTITUCIONAL PRE-ESTRUCTURADO - MUNICIPIO DE ${munUpper}`;
  let nombreArchivo = `MINUTA_${tramiteOTitulo.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}.docx`;
  let lineas: string[] = [];
  let firmantes: { cargo: string; entidad: string; nombre: string }[] = [];

  if (tNorm.includes('autorizaci') || tNorm.includes('rector') || tNorm.includes('escolar')) {
    nombreArchivo = `MINUTA_ACTA_AUTORIZACION_RECTORIA_TIC_${munUpper}.docx`;
    tituloDoc = `ACTA OFICIAL DE CONSEJO DIRECTIVO Y RECTORÍA DE AUTORIZACIÓN PARA CONECTIVIDAD TIC`;
    subtitulo = `INSTITUCIÓN EDUCATIVA RURAL - SEDES FOCALIZADAS DE ${munUpper}`;
    
    lineas.push(`FECHA: ${new Date().toLocaleDateString('es-CO')}`);
    lineas.push(`LUGAR: Sede Educativa Principal, Municipio de ${munNombre}`);
    lineas.push(`SEDES BENEFICIARIAS: ${veredas}\n`);
    lineas.push(`1. OBJETO DE LA AUTORIZACIÓN:`);
    lineas.push(`El Consejo Directivo y la Rectoría autorizan formalmente a la Alcaldía de ${munNombre} y al Ministerio de las TIC para la instalación, anclaje y puesta en servicio de terminales satelitales Starlink, redes de datos LAN y aulas digitales en las sedes rurales antes mencionadas.`);
    lineas.push(`\n2. COMPROMISOS INSTITUCIONALES:`);
    lineas.push(`- Garantizar acceso seguro y despejado al techo o mástil para la fijación de la antena.`);
    lineas.push(`- Custodiar los equipos y terminales de cómputo en el aula asignada.`);
    lineas.push(`- Permitir el acceso coordinado a la señal Wi-Fi a las familias campesinas en horarios no lectivos.`);
    lineas.push(`\nLa presente se expide con destino al expediente de viabilidad BPIN / MinTIC.`);

    firmantes = [
      { cargo: 'RECTOR(A) DE LA INSTITUCIÓN', entidad: `Colegio Rural de ${munNombre}`, nombre: 'Firma y Cédula del Rector' },
      { cargo: 'REPRESENTANTE DE PADRES', entidad: 'Consejo Directivo Escolar', nombre: 'Firma y Cédula Representante' }
    ];
  } else if (tNorm.includes('retie') || tNorm.includes('eléctric') || tNorm.includes('enel')) {
    nombreArchivo = `MINUTA_SOLICITUD_FACTIBILIDAD_RETIE_ENEL_${munUpper}.docx`;
    tituloDoc = `SOLICITUD FORMAL DE CONCEPTO DE FACTIBILIDAD ELÉCTRICA Y CERTIFICACIÓN RETIE`;
    subtitulo = `RADICACIÓN ANTE ENEL COLOMBIA / OPERADOR DE RED`;

    lineas.push(`Señores: ENEL COLOMBIA S.A. ESP - Gerencia de Distribución Cundinamarca`);
    lineas.push(`PROYECTO: ${proyecto.nombre_proyecto.toUpperCase()}`);
    lineas.push(`UBICACIÓN: Sedes Rurales de ${veredas}, Municipio de ${munNombre}\n`);
    lineas.push(`Por medio de la presente, la Alcaldía Municipal solicita formalmente emitir concepto de disponibilidad y factibilidad eléctrica para la conexión de sistemas de respaldo solar e infraestructura de telecomunicaciones bajo el Reglamento Técnico de Instalaciones Eléctricas (RETIE).`);
    lineas.push(`\nMEMORIA DE CARGAS ESTIMADA:`);
    lineas.push(`- Potencia requerida por sede: 1.2 kW (Terminal Starlink + 7 Laptops + Punto Wi-Fi exterior).`);
    lineas.push(`- Sistema de respaldo: Inversor solar híbrido con banco de baterías de litio y puesta a tierra < 10 Ohmios.`);

    firmantes = [
      { cargo: 'SECRETARIO DE PLANEACIÓN', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Planeación Municipal' },
      { cargo: 'INGENIERO ELÉCTRICO FORMULADOR', entidad: 'Dirección Técnica', nombre: 'Matrícula Profesional Copnia' }
    ];
  } else if (tNorm.includes('custodia') || tNorm.includes('apropiaci') || tNorm.includes('wifi') || tNorm.includes('acuerdo')) {
    nombreArchivo = `MINUTA_ACTA_ASAMBLEA_COMUNITARIA_JAC_${munUpper}.docx`;
    tituloDoc = `ACTA DE ASAMBLEA COMUNITARIA DE CUSTODIA Y USO SOCIAL DEL SERVICIO TIC`;
    subtitulo = `JUNTA DE ACCIÓN COMUNAL Y FAMILIAS BENEFICIARIAS DE ${veredas.toUpperCase()}`;

    lineas.push(`Reunidos en asamblea comunitaria los líderes de las veredas ${veredas}, se acuerda formalmente:`);
    lineas.push(`1. RESPONSABILIDAD DE CUSTODIA: La comunidad velará por la integridad de los paneles solares y antenas instaladas, denunciando ante las autoridades cualquier intento de hurto o vandalismo.`);
    lineas.push(`2. REGLAMENTO DE ACCESO: El servicio de internet Wi-Fi priorizará las actividades pedagógicas de los estudiantes. Fuera de jornada escolar, estará abierto de forma gratuita para los habitantes campesinos.`);

    firmantes = [
      { cargo: 'PRESIDENTE(A) JUNTA DE ACCIÓN COMUNAL', entidad: `Veredas de ${munNombre}`, nombre: 'Firma y Cédula Presidente JAC' },
      { cargo: 'COORDINADOR TIC MUNICIPAL', entidad: `Alcaldía de ${munNombre}`, nombre: 'Enlace Municipal TIC' }
    ];
  } else if (tNorm.includes('dane')) {
    nombreArchivo = `MINUTA_OFICIO_CERTIFICACION_DANE_DUE_${munUpper}.docx`;
    tituloDoc = `SOLICITUD OFICIAL DE CERTIFICACIÓN DE CÓDIGOS DANE DUE Y MATRÍCULA SIMAT`;
    subtitulo = `SECRETARÍA DE EDUCACIÓN DE CUNDINAMARCA`;

    lineas.push(`Doctor(a): SECRETARIO(A) DE EDUCACIÓN DE CUNDINAMARCA`);
    lineas.push(`ASUNTO: Solicitud de certificación de códigos DANE oficiales (12 dígitos) y matrícula SIMAT 2026 para sedes rurales de ${munNombre}.\n`);
    lineas.push(`En el marco de la estructuración del proyecto BPIN de conectividad digital satelital, solicitamos certificar los códigos DANE vigentes del Directorio Único de Establecimientos (DUE) para las siguientes sedes:`);
    veredas.split(', ').forEach((v, i) => {
      lineas.push(`- Sede ${i + 1} (${v}): Código DANE [DILIGENCIAR 12 DÍGITOS] | Matrícula SIMAT: [DILIGENCIAR N° ALUMNOS]`);
    });

    firmantes = [
      { cargo: 'ALCALDE MUNICIPAL', entidad: `Municipio de ${munNombre}`, nombre: 'Despacho del Alcalde' },
      { cargo: 'SECRETARIO DE EDUCACIÓN MUNICIPAL', entidad: `Alcaldía de ${munNombre}`, nombre: 'Despacho de Educación' }
    ];
  } else if (tNorm.includes('sostenib') || tNorm.includes('mantenimiento')) {
    nombreArchivo = `MINUTA_CERTIFICADO_SOSTENIBILIDAD_MUNICIPAL_${munUpper}.docx`;
    tituloDoc = `CERTIFICADO INSTITUCIONAL DE SOSTENIBILIDAD Y MANTENIMIENTO POST-INVERSIÓN`;
    subtitulo = `ALCALDÍA MUNICIPAL DE ${munUpper} - DESPACHO DEL ALCALDE`;

    lineas.push(`El suscrito Alcalde Municipal de ${munNombre} (Cundinamarca), en uso de sus facultades legales:`);
    lineas.push(`\nCERTIFICA:`);
    lineas.push(`Que el Municipio de ${munNombre} asume el compromiso presupuestal y operativo de garantizar la operación y el mantenimiento preventivo y correctivo de las obras y equipos del proyecto "${proyecto.nombre_proyecto.toUpperCase()}" una vez sean entregados a satisfacción.`);
    lineas.push(`Los recursos correspondientes serán apropiados en el presupuesto de gastos e inversión de cada vigencia fiscal.`);

    firmantes = [
      { cargo: 'ALCALDE MUNICIPAL', entidad: `Municipio de ${munNombre}`, nombre: 'Despacho del Alcalde' },
      { cargo: 'SECRETARIO DE HACIENDA', entidad: `Municipio de ${munNombre}`, nombre: 'Secretaría de Hacienda Municipal' }
    ];
  } else {
    // Formato genérico formal
    nombreArchivo = `MINUTA_SOPORTE_TECNICO_${munUpper}.docx`;
    tituloDoc = `CONSTANCIA TÉCNICA INSTITUCIONAL DE TERRENO Y CUMPLIMIENTO`;
    subtitulo = `ALCALDÍA MUNICIPAL DE ${munUpper}`;

    lineas.push(`PROYECTO: ${proyecto.nombre_proyecto.toUpperCase()}`);
    lineas.push(`REQUERIMIENTO: ${tramiteOTitulo.toUpperCase()}`);
    lineas.push(`MUNICIPIO: ${munNombre} | ZONA: ${veredas}\n`);
    lineas.push(`Por medio de la presente se certifica el cumplimiento del requerimiento técnico mediante la verificación en terreno efectuada por la comisión de la Secretaría de Planeación y Obras de ${munNombre}.`);

    firmantes = [
      { cargo: 'SECRETARIO DE PLANEACIÓN', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Planeación' }
    ];
  }

  const blob = await generateOfficialDocxBlob({
    tituloPrincipal: tituloDoc,
    subtitulo,
    entidadEmisora: `Alcaldía Municipal de ${munNombre}`,
    tipoDocumento: 'proyecto_mga',
    referenciaProceso: proyecto.codigo_bpin_propuesto || '2026-CAP',
    contenidoTexto: lineas.join('\n'),
    firmantes
  });

  return { blob, nombreArchivo };
}
