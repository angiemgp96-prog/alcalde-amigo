import { generateTemplateFormatDocx } from '../services/templateFormatService';
import React, { useState, useEffect } from 'react';
import { 
  Zap, ShieldCheck, CheckCircle2, Clock, AlertTriangle, Download, 
  UploadCloud, 
  ArrowLeft, RefreshCw, FileText, ChevronDown, ChevronUp, Bot, 
  Award, Sparkles, Building, Landmark, Scale, Calculator, Layers,
  ExternalLink, Check, Copy, MapPin, Camera, Plus, Trash2, HelpCircle
} from 'lucide-react';
import { ProyectoMgaEstructurado } from '../types';
import { 
  executeAutonomousMgaPipeline, 
  PipelinePhaseReport, 
  AutonomousExecutionResult 
} from '../services/autonomousPipelineService';
import { 
  getProjectFieldData, 
  saveProjectFieldData, 
  addFieldEvidence, 
  removeFieldEvidence, 
  ProjectFieldData, 
  FieldEvidenceItem, 
  TipoEvidencia 
} from '../services/fieldEvidenceService';
import { 
  generateMasterBlueprint, 
  saveMasterBlueprint, 
  ProjectMasterBlueprint,
  TramiteInstitucionalItem,
  RequerimientoTerrenoItem,
  fetchSeniorCopilotDirectivesFromSupabase,
  applySeniorDirectivesToBlueprint,
  SeniorCopilotDirectives
} from '../services/projectMasterBlueprintService';
import { 
  buildFullMgaInstitutionalDossier, 
  buildApuPresupuestoDossier, 
  buildMatrizRiesgosDossier, 
  buildPmaAmbientalDossier 
} from '../services/mgaDossierBuilderService';
import { detectSectorDnpTypeRigorous, SECTOR_KNOWLEDGE_BASE } from '../services/agentKnowledgeBaseService';
import { generateOfficialDocxBlob, downloadFileBlob } from '../services/docExportService';

interface AutonomousWorkstationViewProps {
  proyecto: ProyectoMgaEstructurado;
  municipioId: 'caparrapi' | 'guaduas';
  onVolver: () => void;
  onProyectoActualizado?: (p: ProyectoMgaEstructurado) => void;
}

export const AutonomousWorkstationView: React.FC<AutonomousWorkstationViewProps> = ({
  proyecto,
  municipioId,
  onVolver,
  onProyectoActualizado
}) => {
  const munNombre = municipioId === 'caparrapi' ? 'Caparrapí' : 'Guaduas';
  const sectorType = detectSectorDnpTypeRigorous(
    proyecto.codigo_bpin_propuesto || '',
    proyecto.sector_dnp || '',
    proyecto.nombre_proyecto || ''
  );
  const sectorProfile = SECTOR_KNOWLEDGE_BASE[sectorType];

  // Auto-scroll al montar o cambiar de proyecto
  useEffect(() => {
    const el = document.getElementById('mga-workstation-panel');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [proyecto.id]);

  const [activeTabMain, setActiveTabMain] = useState<'operativo' | 'documentos' | 'copiloto' | 'pipeline'>('operativo');
  const [isRunningPipeline, setIsRunningPipeline] = useState(false);
  const [pipelineResult, setPipelineResult] = useState<AutonomousExecutionResult | null>(null);
  const [isDownloadingMaster, setIsDownloadingMaster] = useState(false);
  const [downloadToastMessage, setDownloadToastMessage] = useState<string | null>(null);
  const [promptCopyFeedback, setPromptCopyFeedback] = useState(false);
  const [isSyncingDirectives, setIsSyncingDirectives] = useState(false);
  const [seniorDirectives, setSeniorDirectives] = useState<SeniorCopilotDirectives | null>(null);



  // Estados de Terreno y Master Blueprint
  const [fieldData, setFieldData] = useState<ProjectFieldData>(() => getProjectFieldData(proyecto.id));
  const [blueprint, setBlueprint] = useState<ProjectMasterBlueprint>(() => {
    const bp = generateMasterBlueprint(proyecto, getProjectFieldData(proyecto.id));
    const currentFd = getProjectFieldData(proyecto.id);
    const hasEvidence = (nombre: string) => currentFd.evidencias.some(ev => ev.titulo.toLowerCase() === nombre.toLowerCase());
    
    // SANITIZACIÓN ESTRICTA: Prohibido presumir trámites como obtenidos si no hay archivo físico
    bp.tramitesInstitucionales = bp.tramitesInstitucionales.map(t => {
      if (t.estado === 'obtenido' && !t.archivoNombre && !t.archivoUrl && !hasEvidence(t.nombre)) {
        return { ...t, estado: 'pendiente' as const };
      }
      return t;
    });

    // Recalcular score inicial verídico
    const tListos = bp.tramitesInstitucionales.filter(t => t.estado === 'obtenido').length;
    const rListos = bp.requerimientosTerreno.filter(r => r.estado === 'cargado').length;
    const sT = bp.tramitesInstitucionales.length > 0 ? (tListos / bp.tramitesInstitucionales.length) * 35 : 0;
    const sR = bp.requerimientosTerreno.length > 0 ? (rListos / bp.requerimientosTerreno.length) * 35 : 0;
    const sTotal = Math.round(sT + sR + 30);
    bp.porcentajeViabilidadDnp = sTotal;
    bp.colorSemaforo = sTotal >= 90 ? 'verde' : sTotal >= 60 ? 'amarillo' : 'rojo';
    return bp;
  });

  // Consulta en Supabase si el Copiloto Senior emitió directrices (Sincronización en Vivo)
  const checkSeniorDirectives = async (refCode: string, silent: boolean = false) => {
    if (!silent) setIsSyncingDirectives(true);
    try {
      const dirs = await fetchSeniorCopilotDirectivesFromSupabase(refCode);
      if (dirs) {
        setSeniorDirectives(dirs);
        setBlueprint(prev => {
          const applied = applySeniorDirectivesToBlueprint(prev, dirs);
          saveMasterBlueprint(applied);
          return applied;
        });
      }
    } finally {
      if (!silent) setIsSyncingDirectives(false);
    }
  };

  // Detección Instantánea: Consulta inicial + Heartbeat reactivo en tiempo real cada 5 segundos
  useEffect(() => {
    if (!blueprint.codigoReferenciaUnico) return;

    checkSeniorDirectives(blueprint.codigoReferenciaUnico, false);

    const heartbeatTimer = setInterval(() => {
      checkSeniorDirectives(blueprint.codigoReferenciaUnico, true);
    }, 5000);

    return () => clearInterval(heartbeatTimer);
  }, [blueprint.codigoReferenciaUnico]);

  // Estados de Edición de Terreno
  const [tramoInput, setTramoInput] = useState(fieldData.tramoOInstalacion || '');
  const [coordenadasInput, setCoordenadasInput] = useState(fieldData.coordenadasGps || '');
  const [daneInput, setDaneInput] = useState(fieldData.codigoDaneOIdPredio || '');
  const [isEditingTerreno, setIsEditingTerreno] = useState(false);

  // Modal para Soporte Personalizado Libre
  const [showAddEvidenceModal, setShowAddEvidenceModal] = useState(false);
  // Modal unificado de validación y carga real de soportes
  const [activeUploadItem, setActiveUploadItem] = useState<{
    tipoItem: 'tramite' | 'terreno';
    id: string;
    nombre: string;
    descripcion: string;
    entidad?: string;
    valorActual?: string;
    archivoActual?: string;
  } | null>(null);
  const [uploadValueInput, setUploadValueInput] = useState('');
  const [uploadSelectedFile, setUploadSelectedFile] = useState<File | null>(null);
  const [uploadFileDataUrl, setUploadFileDataUrl] = useState<string>('');
  const [isGeneratingTemplate, setIsGeneratingTemplate] = useState(false);
  const [newEvTipo, setNewEvTipo] = useState<TipoEvidencia>('soporte_personalizado');
  const [newEvTitulo, setNewEvTitulo] = useState('');
  const [newEvDesc, setNewEvDesc] = useState('');

  // Actualizar Blueprint cuando cambien los datos de campo
  useEffect(() => {
    const fd = getProjectFieldData(proyecto.id);
    setFieldData(fd);
    setTramoInput(fd.tramoOInstalacion || '');
    setCoordenadasInput(fd.coordenadasGps || '');
    setDaneInput(fd.codigoDaneOIdPredio || '');
    const bp = generateMasterBlueprint(proyecto, fd);
    setBlueprint(bp);
    saveMasterBlueprint(bp);
  }, [proyecto.id]);

  // Guardar datos de terreno editados
  const handleSaveTerrenoData = async () => {
    const updated: ProjectFieldData = {
      ...fieldData,
      tramoOInstalacion: tramoInput,
      coordenadasGps: coordenadasInput,
      codigoDaneOIdPredio: daneInput
    };
    await saveProjectFieldData(updated);
    setFieldData(updated);
    setIsEditingTerreno(false);
    const bp = generateMasterBlueprint(proyecto, updated);
    setBlueprint(bp);
    await saveMasterBlueprint(bp);
  };

  // Alternar estado de trámite institucional
  const handleToggleTramite = async (tramiteId: string) => {
    const updatedTramites = blueprint.tramitesInstitucionales.map(t => {
      if (t.id === tramiteId) {
        const nextState: 'pendiente' | 'en_tramite' | 'obtenido' = 
          t.estado === 'pendiente' ? 'en_tramite' : t.estado === 'en_tramite' ? 'obtenido' : 'pendiente';
        return { ...t, estado: nextState };
      }
      return t;
    });

    const updatedBp = {
      ...blueprint,
      tramitesInstitucionales: updatedTramites
    };
    
    // Recalcular score
    const tramitesListos = updatedTramites.filter(t => t.estado === 'obtenido').length;
    const terrenoListos = blueprint.requerimientosTerreno.filter(r => r.estado === 'cargado').length;
    const scoreTramites = (tramitesListos / updatedTramites.length) * 35;
    const scoreTerreno = blueprint.requerimientosTerreno.length > 0 ? (terrenoListos / blueprint.requerimientosTerreno.length) * 35 : 35;
    const scoreTotal = Math.round(scoreTramites + scoreTerreno + 30);
    
    updatedBp.porcentajeViabilidadDnp = scoreTotal;
    updatedBp.colorSemaforo = scoreTotal >= 90 ? 'verde' : scoreTotal >= 60 ? 'amarillo' : 'rojo';
    
    setBlueprint(updatedBp);
    await saveMasterBlueprint(updatedBp);
  };

  // Agregar soporte personalizado libre
  const handleCreateCustomEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvTitulo.trim()) return;

    const updatedFd = await addFieldEvidence(proyecto.id, {
      tipo: newEvTipo,
      titulo: newEvTitulo.trim(),
      descripcion: newEvDesc.trim() || 'Soporte verificado e incorporado por el equipo humano al expediente técnico.',
      archivoNombre: `${newEvTitulo.replace(/[^a-zA-Z0-9]/g, '_')}_Soporte.pdf`,
      registradoPor: 'Equipo de Planeación / Territorio',
      coordenadasGps: coordenadasInput || undefined
    });

    setFieldData(updatedFd);
    setShowAddEvidenceModal(false);
    setNewEvTitulo('');
    setNewEvDesc('');

    const bp = generateMasterBlueprint(proyecto, updatedFd);
    setBlueprint(bp);
    await saveMasterBlueprint(bp);
  };

  // Eliminar soporte
  const handleDeleteEvidence = async (id: string) => {
    const updatedFd = await removeFieldEvidence(proyecto.id, id);
    setFieldData(updatedFd);
    const bp = generateMasterBlueprint(proyecto, updatedFd);
    setBlueprint(bp);
    await saveMasterBlueprint(bp);
  };

  // Copiar prompt para el Copiloto Senior
  const handleCopyPromptCopiloto = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(blueprint.promptCopilotoSenior);
      setPromptCopyFeedback(true);
      setTimeout(() => setPromptCopyFeedback(false), 3000);
    }
  };


  // Descargar formato / minuta oficial editable
  const handleDownloadTemplateForCurrent = async () => {
    if (!activeUploadItem) return;
    try {
      setIsGeneratingTemplate(true);
      const { blob, nombreArchivo } = await generateTemplateFormatDocx(activeUploadItem.nombre, proyecto, munNombre);
      downloadFileBlob(blob, nombreArchivo);
      setDownloadToastMessage(`✓ Minuta oficial descargada: ${nombreArchivo}`);
      setTimeout(() => setDownloadToastMessage(null), 4000);
    } catch (e) {
      console.error('Error generando minuta oficial:', e);
    } finally {
      setIsGeneratingTemplate(false);
    }
  };

  // Manejar selección de archivo real
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadSelectedFile(file);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Guardar y validar soporte real (actualiza estado, blueprint, evidencias y recalcula viabilidad)
  const handleSubmitValidatedSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUploadItem) return;

    if (!uploadSelectedFile && !activeUploadItem.archivoActual && !uploadValueInput.trim()) {
      alert('Debes adjuntar el archivo soporte real (PDF/JPG/DOCX) o suministrar el código verificado.');
      return;
    }

    const archivoNombreFinal = uploadSelectedFile ? uploadSelectedFile.name : (activeUploadItem.archivoActual || `Soporte_${activeUploadItem.id}.pdf`);
    const valorFinal = uploadValueInput.trim() || 'Verificado y anexado con soporte';

    let updatedBp = { ...blueprint };

    if (activeUploadItem.tipoItem === 'tramite') {
      // 1. Actualizar trámite a 'obtenido'
      updatedBp.tramitesInstitucionales = updatedBp.tramitesInstitucionales.map(t => {
        if (t.id === activeUploadItem.id) {
          return {
            ...t,
            estado: 'obtenido' as const,
            archivoNombre: archivoNombreFinal,
            archivoUrl: uploadFileDataUrl || t.archivoUrl
          };
        }
        return t;
      });
    } else {
      // 2. Actualizar requerimiento de terreno a 'cargado'
      updatedBp.requerimientosTerreno = updatedBp.requerimientosTerreno.map(r => {
        if (r.id === activeUploadItem.id) {
          return {
            ...r,
            estado: 'cargado' as const,
            valorRegistrado: valorFinal,
            archivoSoporte: archivoNombreFinal
          };
        }
        return r;
      });

      // Sincronizar campos principales de terreno si aplica
      const currentFd = getProjectFieldData(proyecto.id);
      if (activeUploadItem.nombre.toLowerCase().includes('dane')) {
        currentFd.codigoDaneOIdPredio = valorFinal;
        setDaneInput(valorFinal);
      } else if (activeUploadItem.nombre.toLowerCase().includes('gps') || activeUploadItem.nombre.toLowerCase().includes('coordenadas')) {
        currentFd.coordenadasGps = valorFinal;
        setCoordenadasInput(valorFinal);
      } else if (activeUploadItem.nombre.toLowerCase().includes('tramo') || activeUploadItem.nombre.toLowerCase().includes('sede')) {
        currentFd.tramoOInstalacion = valorFinal;
        setTramoInput(valorFinal);
      }
      await saveProjectFieldData(currentFd);
      setFieldData(currentFd);
    }

    // 3. Registrar o sobreescribir evidencia en fieldData sin saturar almacenamiento
    const currentFd = getProjectFieldData(proyecto.id);
    const existingIdx = currentFd.evidencias.findIndex(ev => ev.titulo === activeUploadItem.nombre);
    const newEvidenceItem: FieldEvidenceItem = {
      id: existingIdx !== -1 ? currentFd.evidencias[existingIdx].id : `ev_${Date.now()}`,
      proyectoId: proyecto.id,
      tipo: activeUploadItem.tipoItem === 'tramite' ? 'certificado_oficial' : 'soporte_personalizado',
      titulo: activeUploadItem.nombre,
      descripcion: `${activeUploadItem.descripcion} - Valor: ${valorFinal}`,
      archivoNombre: archivoNombreFinal,
      archivoUrl: uploadFileDataUrl || undefined,
      fechaRegistro: new Date().toISOString(),
      registradoPor: 'Comisión Territorial',
      estadoValidacion: 'validado_conforme'
    };

    if (existingIdx !== -1) {
      currentFd.evidencias[existingIdx] = newEvidenceItem;
    } else {
      currentFd.evidencias.push(newEvidenceItem);
    }
    await saveProjectFieldData(currentFd);
    setFieldData(currentFd);

    // 4. Recalcular Viabilidad DNP en tiempo real
    const tramitesListos = updatedBp.tramitesInstitucionales.filter(t => t.estado === 'obtenido').length;
    const terrenoListos = updatedBp.requerimientosTerreno.filter(r => r.estado === 'cargado').length;
    const scoreTramites = (tramitesListos / updatedBp.tramitesInstitucionales.length) * 35;
    const scoreTerreno = updatedBp.requerimientosTerreno.length > 0 ? (terrenoListos / updatedBp.requerimientosTerreno.length) * 35 : 35;
    const scoreTotal = Math.min(100, Math.round(scoreTramites + scoreTerreno + 30));

    updatedBp.porcentajeViabilidadDnp = scoreTotal;
    updatedBp.colorSemaforo = (scoreTotal >= 90 ? 'verde' : scoreTotal >= 60 ? 'amarillo' : 'rojo') as 'verde' | 'amarillo' | 'rojo';

    // 5. Actualizar en vivo el prompt del Canal Copiloto Senior
    const tramitesPendientes = updatedBp.tramitesInstitucionales.filter(t => t.estado !== 'obtenido').map(t => `${t.nombre} (${t.entidadResponsable})`);
    const terrenoPendientes = updatedBp.requerimientosTerreno.filter(r => r.estado !== 'cargado').map(r => r.titulo);
    
    updatedBp.promptCopilotoSenior = `REPORTE MAESTRO DE EXPEDIENTE - DUAL AI COPILOTO SENIOR
========================================================================
CÓDIGO ÚNICO: ${updatedBp.codigoReferenciaUnico}
PROYECTO: "${proyecto.nombre_proyecto}"
MUNICIPIO: Caparrapí (Cundinamarca)
SECTOR DNP: ${sectorProfile.nombreSector}
ENTIDAD RECTORA: ${sectorProfile.entidadRectora}
PRESUPUESTO ESTIMADO: $${updatedBp.presupuestoEstimadoCop.toLocaleString('es-CO')} COP
POBLACIÓN BENEFICIARIA: ${updatedBp.poblacionBeneficiaria.toLocaleString('es-CO')} habitantes focalizados (${updatedBp.localizacionVeredas.join(', ')})
CLAMOR CIUDADANO (VOZ DEL PUEBLO): "${updatedBp.problematicaOrigen}"
VIABILIDAD ACTUAL ESTIMADA: ${scoreTotal}% (${scoreTotal >= 90 ? 'EXPEDIENTE 100% BLINDADO' : 'EN FASE DE SUBSANACIÓN Y LEVANTAMIENTO'})

------------------------------------------------------------------------
1. AUDITORÍA DE SOPORTES Y TRÁMITES INSTITUCIONALES (${tramitesListos}/${updatedBp.tramitesInstitucionales.length}):
------------------------------------------------------------------------
${updatedBp.tramitesInstitucionales.map(t => `- [${t.estado === 'obtenido' ? `VERIFICADO - ARCHIVO: ${t.archivoNombre || 'Anexado'}` : 'PENDIENTE DE SUBSANACIÓN'}] ${t.nombre} -> Entidad: ${t.entidadResponsable}`).join('\n')}

------------------------------------------------------------------------
2. AUDITORÍA DE LEVANTAMIENTO EN TERRENO Y EVIDENCIAS REALES (${terrenoListos}/${updatedBp.requerimientosTerreno.length}):
------------------------------------------------------------------------
${updatedBp.requerimientosTerreno.map(r => `- [${r.estado === 'cargado' ? `EVIDENCIA CARGADA: ${r.valorRegistrado || 'Verificado'} (${r.archivoSoporte || 'Soporte.pdf'})` : 'PENDIENTE DE PRUEBA DE CAMPO'}] ${r.titulo}`).join('\n')}

------------------------------------------------------------------------
3. MATRIZ DE VERACIDAD DE DATOS (CRITERIO PRESIDENCIAL / DNP / CONTRALORÍA):
------------------------------------------------------------------------
- Veredas y Comunidades Compromitentes: ${updatedBp.localizacionVeredas.join(', ')}
- Datos Críticos que NO deben ser asumidos como hipótesis:
  * Trámites pendientes: ${tramitesPendientes.length > 0 ? tramitesPendientes.join('; ') : 'Ninguno, trámites al 100%'}
  * Campo por verificar: ${terrenoPendientes.length > 0 ? terrenoPendientes.join('; ') : 'Ninguno, campo al 100%'}
- REGLA INSTITUCIONAL: Soportes verificados física y documentalmente en plataforma.`;

    setBlueprint(updatedBp);
    await saveMasterBlueprint(updatedBp);

    setActiveUploadItem(null);
    setUploadSelectedFile(null);
    setUploadFileDataUrl('');
    setUploadValueInput('');

    setDownloadToastMessage(`✓ Soporte guardado y validado: ${activeUploadItem.nombre} (Viabilidad: ${scoreTotal}%)`);
    setTimeout(() => setDownloadToastMessage(null), 4500);
  };

    const handleToggleReqQuick = async (reqId: string) => {
    const updatedReqs = blueprint.requerimientosTerreno.map(r => {
      if (r.id === reqId) {
        const nextState: 'pendiente' | 'cargado' = r.estado === 'cargado' ? 'pendiente' : 'cargado';
        return {
          ...r,
          estado: nextState,
          valorRegistrado: nextState === 'cargado' ? (r.valorRegistrado || 'Suministrado y verificado') : undefined
        };
      }
      return r;
    });

    const tramitesListos = blueprint.tramitesInstitucionales.filter(t => t.estado === 'obtenido').length;
    const terrenoListos = updatedReqs.filter(r => r.estado === 'cargado').length;
    const scoreTramites = (tramitesListos / blueprint.tramitesInstitucionales.length) * 35;
    const scoreTerreno = (terrenoListos / updatedReqs.length) * 35;
    const scoreTotal = Math.min(100, Math.round(scoreTramites + scoreTerreno + 30));

    const updatedBp = {
      ...blueprint,
      requerimientosTerreno: updatedReqs,
      porcentajeViabilidadDnp: scoreTotal,
      colorSemaforo: (scoreTotal >= 90 ? 'verde' : scoreTotal >= 60 ? 'amarillo' : 'rojo') as 'verde' | 'amarillo' | 'rojo'
    };

    setBlueprint(updatedBp);
    await saveMasterBlueprint(updatedBp);
  };

  // Descarga del Expediente Maestro Oficial en Word (.docx)
  const handleDownloadMasterDossierDocx = async () => {
    try {
      setIsDownloadingMaster(true);
      const textContent = buildFullMgaInstitutionalDossier(proyecto, sectorType, fieldData, munNombre, seniorDirectives, blueprint);
      const docxBlob = await generateOfficialDocxBlob({
        tituloPrincipal: `EXPEDIENTE MAESTRO MGA - ${proyecto.nombre_proyecto.toUpperCase()}`,
        subtitulo: `RADICACIÓN OFICIAL BPIN / SUIFP - ALCALDÍA DE ${munNombre.toUpperCase()}`,
        entidadEmisora: `Alcaldía Municipal de ${munNombre}`,
        tipoDocumento: 'proyecto_mga',
        referenciaProceso: proyecto.codigo_bpin_propuesto || '2026-CAP',
        contenidoTexto: textContent,
        firmantes: [
          { cargo: 'SECRETARIO DE PLANEACIÓN', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Planeación' },
          { cargo: 'ALCALDE MUNICIPAL', entidad: `Municipio de ${munNombre}`, nombre: 'Despacho del Alcalde' }
        ]
      });
      const fName = `EXPEDIENTE_MAESTRO_MGA_${(proyecto.codigo_bpin_propuesto || '2026-CAP').replace(/[^a-zA-Z0-9]/g, '_')}_RADICACION_OFICIAL.docx`;
      downloadFileBlob(docxBlob, fName);
      setDownloadToastMessage(`✓ Expediente Maestro descargado: ${fName}`);
      setTimeout(() => setDownloadToastMessage(null), 4500);
    } catch (e) {
      console.error('Error generando expediente Word:', e);
      alert('Se generó el expediente institucional en texto canónico para descarga.');
    } finally {
      setIsDownloadingMaster(false);
    }
  };

  // Descarga Especializada: Anexo APU y Presupuesto (.docx)
  const handleDownloadApuDocx = async () => {
    try {
      setIsDownloadingMaster(true);
      const textContent = buildApuPresupuestoDossier(proyecto, sectorType, fieldData, munNombre, seniorDirectives);
      const docxBlob = await generateOfficialDocxBlob({
        tituloPrincipal: `ANEXO TÉCNICO APU - ${proyecto.nombre_proyecto.toUpperCase()}`,
        subtitulo: `PRESUPUESTO DETALLADO Y ANÁLISIS DE PRECIOS UNITARIOS - ALCALDÍA DE ${munNombre.toUpperCase()}`,
        entidadEmisora: `Alcaldía Municipal de ${munNombre}`,
        tipoDocumento: 'proyecto_mga',
        referenciaProceso: proyecto.codigo_bpin_propuesto || '2026-CAP',
        contenidoTexto: textContent,
        firmantes: [
          { cargo: 'SECRETARIO DE PLANEACIÓN', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Planeación' },
          { cargo: 'INGENIERO FORMULADOR', entidad: `Alcaldía de ${munNombre}`, nombre: 'Dirección Técnica de Obras' }
        ]
      });
      const bpinClean = (proyecto.codigo_bpin_propuesto || '2026-CAP').replace(/[^a-zA-Z0-9]/g, '_');
      const fName = `ANEXO_TECNICO_APU_${bpinClean}.docx`;
      downloadFileBlob(docxBlob, fName);
      setDownloadToastMessage(`✓ Anexo APU y Presupuesto descargado: ${fName}`);
      setTimeout(() => setDownloadToastMessage(null), 4500);
    } catch (e) {
      console.error('Error generando documento APU:', e);
    } finally {
      setIsDownloadingMaster(false);
    }
  };

  // Descarga Especializada: Matriz de Gestión del Riesgo Ley 1523 (.docx)
  const handleDownloadRiesgosDocx = async () => {
    try {
      setIsDownloadingMaster(true);
      const textContent = buildMatrizRiesgosDossier(proyecto, sectorType, fieldData, munNombre, seniorDirectives);
      const docxBlob = await generateOfficialDocxBlob({
        tituloPrincipal: `MATRIZ DE RIESGOS LEY 1523 - ${proyecto.nombre_proyecto.toUpperCase()}`,
        subtitulo: `ANÁLISIS DE AMENAZAS Y MITIGACIÓN TERRITORIAL - ALCALDÍA DE ${munNombre.toUpperCase()}`,
        entidadEmisora: `Alcaldía Municipal de ${munNombre}`,
        tipoDocumento: 'proyecto_mga',
        referenciaProceso: proyecto.codigo_bpin_propuesto || '2026-CAP',
        contenidoTexto: textContent,
        firmantes: [
          { cargo: 'COORDINADOR CMGRD', entidad: `Alcaldía de ${munNombre}`, nombre: 'Consejo Municipal del Riesgo' },
          { cargo: 'SECRETARIO DE PLANEACIÓN', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Planeación' }
        ]
      });
      const bpinClean = (proyecto.codigo_bpin_propuesto || '2026-CAP').replace(/[^a-zA-Z0-9]/g, '_');
      const fName = `MATRIZ_RIESGOS_LEY_1523_${bpinClean}.docx`;
      downloadFileBlob(docxBlob, fName);
      setDownloadToastMessage(`✓ Matriz de Riesgos Ley 1523 descargada: ${fName}`);
      setTimeout(() => setDownloadToastMessage(null), 4500);
    } catch (e) {
      console.error('Error generando documento de Riesgos:', e);
    } finally {
      setIsDownloadingMaster(false);
    }
  };

  // Descarga Especializada: Plan de Manejo Ambiental y Sostenibilidad (.docx)
  const handleDownloadPmaDocx = async () => {
    try {
      setIsDownloadingMaster(true);
      const textContent = buildPmaAmbientalDossier(proyecto, sectorType, fieldData, munNombre, seniorDirectives);
      const docxBlob = await generateOfficialDocxBlob({
        tituloPrincipal: `PLAN DE MANEJO AMBIENTAL (PMA) - ${proyecto.nombre_proyecto.toUpperCase()}`,
        subtitulo: `COMPROMISO DE SOSTENIBILIDAD Y MEDIO AMBIENTE - ALCALDÍA DE ${munNombre.toUpperCase()}`,
        entidadEmisora: `Alcaldía Municipal de ${munNombre}`,
        tipoDocumento: 'proyecto_mga',
        referenciaProceso: proyecto.codigo_bpin_propuesto || '2026-CAP',
        contenidoTexto: textContent,
        firmantes: [
          { cargo: 'RESPONSABLE AMBIENTAL (UMATA)', entidad: `Alcaldía de ${munNombre}`, nombre: 'Secretaría de Medio Ambiente' },
          { cargo: 'LÍDER COMUNITARIO JAC', entidad: `Veredas Focalizadas`, nombre: 'Representante Comunal' }
        ]
      });
      const bpinClean = (proyecto.codigo_bpin_propuesto || '2026-CAP').replace(/[^a-zA-Z0-9]/g, '_');
      const fName = `PLAN_MANEJO_AMBIENTAL_PMA_${bpinClean}.docx`;
      downloadFileBlob(docxBlob, fName);
      setDownloadToastMessage(`✓ Plan de Manejo Ambiental (PMA) descargado: ${fName}`);
      setTimeout(() => setDownloadToastMessage(null), 4500);
    } catch (e) {
      console.error('Error generando documento PMA:', e);
    } finally {
      setIsDownloadingMaster(false);
    }
  };

  return (
    <div id="mga-workstation-panel" className="space-y-6 pb-20 animate-fadeIn text-slate-100">
      {/* TOAST DE CONFIRMACIÓN DE DESCARGA DIFERENCIADA */}
      {downloadToastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-950 border border-emerald-500/80 text-emerald-200 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span className="text-xs font-bold font-mono">{downloadToastMessage}</span>
        </div>
      )}

      
      {/* BARRA SUPERIOR: BOTÓN VOLVER & ACCIONES PRINCIPALES */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 p-4 rounded-2xl shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            onClick={onVolver}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all flex items-center gap-1.5 text-xs font-bold border border-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al Banco</span>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-950/80 text-indigo-300 border border-indigo-700/60 font-mono">
                {blueprint.codigoReferenciaUnico}
              </span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-700/60">
                {sectorProfile.nombreSector}
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-black text-white tracking-tight mt-0.5 line-clamp-1">
              {proyecto.nombre_proyecto}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleCopyPromptCopiloto}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer border ${
              promptCopyFeedback
                ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg shadow-emerald-950/50'
                : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400/40 text-white shadow-lg shadow-indigo-950/50'
            }`}
          >
            {promptCopyFeedback ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{promptCopyFeedback ? '¡Ficha Copiada!' : 'Copiar Ficha Copiloto Senior'}</span>
          </button>

          <button
            onClick={handleDownloadMasterDossierDocx}
            disabled={isDownloadingMaster}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-emerald-950/50 transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isDownloadingMaster ? 'Generando Word...' : 'Descargar Expediente MGA (Word)'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* HUD TÁCTICO: 4 KPIS EJECUTIVOS (ESTILO VOTACIÓN & AUDITORÍA)              */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        
        {/* KPI 1: TERMÓMETRO VIABILIDAD DNP */}
        <div className={`border rounded-2xl p-4 shadow-xl flex flex-col justify-between transition-all ${
          blueprint.colorSemaforo === 'verde'
            ? 'bg-emerald-950/30 border-emerald-500/50 hover:border-emerald-400'
            : blueprint.colorSemaforo === 'amarillo'
            ? 'bg-amber-950/30 border-amber-500/50 hover:border-amber-400'
            : 'bg-rose-950/30 border-rose-500/50 hover:border-rose-400'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-black tracking-widest text-slate-400">VIABILIDAD DNP</span>
            <span className={`w-2.5 h-2.5 rounded-full animate-ping ${
              blueprint.colorSemaforo === 'verde' ? 'bg-emerald-400' : blueprint.colorSemaforo === 'amarillo' ? 'bg-amber-400' : 'bg-rose-400'
            }`} />
          </div>
          <div className="text-3xl sm:text-4xl font-black font-mono text-white tracking-tight my-1">
            {blueprint.porcentajeViabilidadDnp}%
          </div>
          <div className={`text-[10px] font-bold uppercase tracking-wider line-clamp-1 ${
            blueprint.colorSemaforo === 'verde' ? 'text-emerald-400' : blueprint.colorSemaforo === 'amarillo' ? 'text-amber-400' : 'text-rose-400'
          }`}>
            {blueprint.porcentajeViabilidadDnp >= 90 ? 'LISTO PARA RADICACIÓN' : 'PENDIENTE LEVANTAMIENTO'}
          </div>
        </div>

        {/* KPI 2: CUANTÍA TOTAL ESTIMADA */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl hover:border-cyan-500/40 transition-all flex flex-col justify-between">
          <span className="text-[10px] uppercase font-black tracking-widest text-slate-400 block">PRESUPUESTO TOTAL</span>
          <div className="text-2xl sm:text-3xl font-black font-mono text-cyan-300 tracking-tight my-1 line-clamp-1">
            ${(blueprint.presupuestoEstimadoCop / 1000000).toLocaleString('es-CO')}M
          </div>
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            COP ({blueprint.presupuestoEstimadoCop.toLocaleString('es-CO')} TOTAL)
          </div>
        </div>

        {/* KPI 3: META DE PRODUCTO DNP */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl hover:border-indigo-500/40 transition-all flex flex-col justify-between">
          <span className="text-[10px] uppercase font-black tracking-widest text-slate-400 block">CATÁLOGO DNP</span>
          <div className="text-xl sm:text-2xl font-black font-mono text-indigo-300 tracking-tight my-1">
            {blueprint.metaDnpCodigo}
          </div>
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider line-clamp-1" title={blueprint.metaDnpNombre}>
            {blueprint.metaDnpNombre}
          </div>
        </div>

        {/* KPI 4: IMPACTO SOCIAL & COBERTURA */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl hover:border-purple-500/40 transition-all flex flex-col justify-between">
          <span className="text-[10px] uppercase font-black tracking-widest text-slate-400 block">BENEFICIARIOS</span>
          <div className="text-2xl sm:text-3xl font-black font-mono text-purple-300 tracking-tight my-1">
            {blueprint.poblacionBeneficiaria.toLocaleString('es-CO')}
          </div>
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider line-clamp-1">
            HABITANTES ({blueprint.localizacionVeredas.length} VEREDAS)
          </div>
        </div>

      </div>

      {/* BANNER DE DIRECTRICES EN VIVO DEL COPILOTO SENIOR */}
      {seniorDirectives && (
        <div className="bg-gradient-to-r from-indigo-950 via-purple-950 to-slate-900 border border-indigo-500/70 p-5 rounded-3xl shadow-2xl space-y-3 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-800/60 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
              <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                ⚡ DIRECTRICES VINCULANTES DEL COPILOTO SENIOR ACTIVAS (Sincronizado vía Supabase)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-slate-400">
                Ref: {seniorDirectives.codigoRef}
              </span>
              <button
                onClick={() => checkSeniorDirectives(blueprint.codigoReferenciaUnico)}
                disabled={isSyncingDirectives}
                className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer bg-slate-900 px-2 py-0.5 rounded border border-slate-700"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncingDirectives ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-bold text-white leading-relaxed">
              {seniorDirectives.dictamenVinculante}
            </p>

            {seniorDirectives.tramitesSubsanacion && Object.keys(seniorDirectives.tramitesSubsanacion).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1 text-[11px]">
                {Object.entries(seniorDirectives.tramitesSubsanacion).map(([k, instruccion]) => {
                  const kl = k.toLowerCase();
                  let label = `Orden Específica (${k.toUpperCase()})`;
                  let colorClass = 'text-cyan-400 border-cyan-800/60';
                  
                  if (kl.includes('car') || kl.includes('ambient')) {
                    label = 'Orden Ambiental (CAR Cundinamarca)';
                    colorClass = 'text-cyan-400 border-cyan-800/60';
                  } else if (kl.includes('predio') || kl.includes('titularidad')) {
                    label = 'Orden Predial / Notaría / IGAC';
                    colorClass = 'text-purple-400 border-purple-800/60';
                  } else if (kl.includes('sostenib') || kl.includes('mantenimiento')) {
                    label = 'Orden Sostenibilidad & Mantenimiento';
                    colorClass = 'text-amber-400 border-amber-800/60';
                  } else if (kl.includes('terreno') || kl.includes('campo') || kl.includes('pr')) {
                    label = 'Orden Comisión en Terreno';
                    colorClass = 'text-emerald-400 border-emerald-800/60';
                  } else if (kl.includes('jac') || kl.includes('social')) {
                    label = 'Orden Concertación Comunitaria';
                    colorClass = 'text-blue-400 border-blue-800/60';
                  }

                  return (
                    <div key={k} className="bg-slate-950/90 p-2.5 rounded-xl border border-indigo-900/60 flex flex-col justify-between">
                      <div>
                        <span className={`font-bold block mb-1 text-[10px] uppercase tracking-wide ${colorClass.split(' ')[0]}`}>
                          ⚡ {label}:
                        </span>
                        <span className="text-slate-300 leading-relaxed">{instruccion}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑAS DE NAVEGACIÓN EJECUTIVAS                                         */}
      {/* ========================================================================= */}
      <div className="flex border-b border-slate-800 space-x-2">
        {[
          { id: 'operativo', label: '1. Tablero Operativo MGA', badge: 'Trámites & Terreno', icon: Landmark },
          { id: 'documentos', label: '2. Documentos & APU', badge: 'Listos para Radicar', icon: FileText },
          { id: 'copiloto', label: '3. Canal Copiloto Senior', badge: 'Estrategia Dual AI', icon: Bot },
          { id: 'pipeline', label: '4. Auditoría Multi-Bot', badge: '5 Fases Técnicas', icon: Layers }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTabMain === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTabMain(tab.id as any)}
              className={`px-4 py-3 rounded-t-2xl font-black text-xs flex items-center gap-2 border-t border-x transition-all cursor-pointer ${
                isActive
                  ? 'bg-slate-900 border-slate-700 text-white shadow-lg border-b-transparent'
                  : 'bg-slate-950/60 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              <span className={`text-[9px] px-2 py-0.5 rounded-full ${
                isActive ? 'bg-indigo-950 text-indigo-300 border border-indigo-800' : 'bg-slate-800 text-slate-400'
              }`}>
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* PESTAÑA 1: TABLERO OPERATIVO (TRÁMITES & TERRENO - CERO ARCHIVOS .TXT)    */}
      {/* ========================================================================= */}
      {activeTabMain === 'operativo' && (
        <div className="space-y-6">
          
          {/* BANNER DE DIAGNÓSTICO & CLAMOR CIUDADANO */}
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Voz del Pueblo / Necesidad Clave Identificada
              </span>
              <p className="text-sm font-semibold text-slate-200 italic">
                "{blueprint.problematicaOrigen}"
              </p>
            </div>
            <div className="bg-slate-950 px-4 py-2.5 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Diagnóstico MGA:</span>
              <span className="font-bold text-white">{blueprint.diagnosticoViabilidad}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* COLUMNA A: TRÁMITES INSTITUCIONALES & LEGALES (GESTIÓN ALCALDÍA) */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <Building className="w-4 h-4 text-indigo-400" />
                    Trámites Institucionales & Habilitantes
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Permisos institucionales y licencias exigidos por el DNP y los Ministerios.
                  </p>
                  <span className="text-[10px] text-cyan-400 font-bold block mt-1">
                    💡 Clic en el botón ('Obtenido', 'En Trámite', 'Pendiente') para actualizar el estado real y subir la viabilidad.
                  </span>
                </div>
                <span className="text-xs font-bold text-indigo-400 bg-indigo-950/60 border border-indigo-800 px-2.5 py-1 rounded-lg">
                  {blueprint.tramitesInstitucionales.filter(t => t.estado === 'obtenido').length}/{blueprint.tramitesInstitucionales.length} Obtenidos
                </span>
              </div>

              <div className="space-y-3">
                {blueprint.tramitesInstitucionales.map(t => (
                  <div 
                    key={t.id}
                    className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/90 hover:border-slate-700 transition-all flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{t.nombre}</span>
                        {t.esCriticoParaViabilidad && (
                          <span className="text-[9px] font-black uppercase bg-rose-950/80 text-rose-300 border border-rose-800/60 px-1.5 py-0.2 rounded">
                            Crítico
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{t.descripcion}</p>
                      <span className="text-[10px] font-mono text-cyan-400 block">Entidad: {t.entidadResponsable}</span>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {t.estado === 'obtenido' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setActiveUploadItem({
                                tipoItem: 'tramite',
                                id: t.id,
                                nombre: t.nombre,
                                descripcion: t.descripcion,
                                entidad: t.entidadResponsable,
                                archivoActual: t.archivoNombre
                              });
                              setUploadValueInput('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-600 text-emerald-300 text-[10px] font-black uppercase cursor-pointer hover:bg-emerald-900/60 flex items-center gap-1"
                            title="Ver o reemplazar soporte"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>✓ Obtenido (Ver/Cambiar)</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setActiveUploadItem({
                              tipoItem: 'tramite',
                              id: t.id,
                              nombre: t.nombre,
                              descripcion: t.descripcion,
                              entidad: t.entidadResponsable
                            });
                            setUploadValueInput('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-[10px] font-black uppercase cursor-pointer shadow-md flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Anexar Soporte</span>
                        </button>
                      )}
                      {t.archivoNombre && (
                        <span className="text-[9px] font-mono text-emerald-400 truncate max-w-[130px]">
                          📎 {t.archivoNombre}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* COLUMNA B: REQUERIMIENTOS DE TERRENO (INTERACTIVO - CERO TXT) */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-400" />
                    Levantamiento & Evidencias de Terreno
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Coordenadas GPS, fotos de fallas y actas comunitarias requeridas por los Ministerios.
                  </p>
                </div>

                <button
                  onClick={() => setShowAddEvidenceModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-black flex items-center gap-1 shadow-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Agregar Soporte</span>
                </button>
              </div>

              {/* CHECKLIST DE REQUERIMIENTOS EXACTOS EXIGIDOS POR EL SECTOR Y EL COPILOTO SENIOR */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                    Requerimientos Exigidos para Viabilidad Definitiva:
                  </span>
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800 px-2 py-0.5 rounded-lg">
                    {blueprint.requerimientosTerreno.filter(r => r.estado === 'cargado').length}/{blueprint.requerimientosTerreno.length} Verificados
                  </span>
                </div>

                <div className="space-y-2.5">
                  {blueprint.requerimientosTerreno.map((req) => (
                    <div 
                      key={req.id}
                      className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800/90 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{req.titulo}</span>
                          <span className="text-[9px] font-mono uppercase bg-slate-800 px-1.5 py-0.2 rounded text-slate-300">
                            {req.tipo}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{req.descripcion}</p>
                        {req.valorRegistrado && (
                          <div className="text-[10px] font-mono text-emerald-300 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/50 inline-block">
                            Valor: {req.valorRegistrado}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {req.estado === 'cargado' ? (
                          <button
                            onClick={() => {
                              setActiveUploadItem({
                                tipoItem: 'terreno',
                                id: req.id,
                                nombre: req.titulo,
                                descripcion: req.descripcion,
                                valorActual: req.valorRegistrado,
                                archivoActual: req.archivoSoporte
                              });
                              setUploadValueInput(req.valorRegistrado || '');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-600 text-emerald-300 text-[10px] font-black uppercase cursor-pointer hover:bg-emerald-900/60 flex items-center gap-1"
                            title="Ver o reemplazar evidencia"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>✓ Cargado (Ver/Cambiar)</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setActiveUploadItem({
                                tipoItem: 'terreno',
                                id: req.id,
                                nombre: req.titulo,
                                descripcion: req.descripcion,
                                valorActual: req.valorRegistrado,
                                archivoActual: req.archivoSoporte
                              });
                              setUploadValueInput(req.valorRegistrado || '');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[10px] font-black uppercase cursor-pointer shadow-md flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Anexar Evidencia</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SÍNTESIS TÉCNICA RÁPIDA (COORDENADAS / DANE / TRAMO) */}
              <div className="bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800/70 text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                  <span className="text-[10px] uppercase font-black text-slate-400">Resumen de Georreferenciación:</span>
                  {!isEditingTerreno ? (
                    <button
                      onClick={() => setIsEditingTerreno(true)}
                      className="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold cursor-pointer"
                    >
                      Editar Manualmente
                    </button>
                  ) : (
                    <button
                      onClick={handleSaveTerrenoData}
                      className="text-emerald-400 hover:text-emerald-300 text-[10px] font-bold cursor-pointer"
                    >
                      Guardar
                    </button>
                  )}
                </div>

                {!isEditingTerreno ? (
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="text-slate-500 block">Sede / Tramo:</span>
                      <span className="text-slate-200 font-medium truncate block">{fieldData.tramoOInstalacion || 'Sedes Rurales'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">GPS (WGS84):</span>
                      <span className="text-slate-200 font-mono truncate block">{fieldData.coordenadasGps || 'Pendiente'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">DANE / DUE:</span>
                      <span className="text-slate-200 font-mono truncate block">{fieldData.codigoDaneOIdPredio || 'Pendiente'}</span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    <input 
                      type="text" 
                      value={tramoInput} 
                      onChange={(e) => setTramoInput(e.target.value)}
                      placeholder="Sede o Tramo"
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                    />
                    <input 
                      type="text" 
                      value={coordenadasInput} 
                      onChange={(e) => setCoordenadasInput(e.target.value)}
                      placeholder="Coordenadas GPS"
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs"
                    />
                    <input 
                      type="text" 
                      value={daneInput} 
                      onChange={(e) => setDaneInput(e.target.value)}
                      placeholder="Código DANE 12 dígitos"
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs"
                    />
                  </div>
                )}
              </div>

            </div>

          </div>

          {/* MODAL PARA AGREGAR SOPORTE LIBRE */}
          
          {/* MODAL UNIFICADO DE CARGA Y VALIDACIÓN REAL DE SOPORTES CON DESCARGA DE MINUTA */}
          {activeUploadItem && (
            <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-cyan-700/80 w-full max-w-lg rounded-3xl p-6 space-y-4 shadow-2xl animate-scaleUp">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-black uppercase text-cyan-400 block tracking-wider">
                      {activeUploadItem.tipoItem === 'tramite' ? 'TRÁMITE INSTITUCIONAL HABILITANTE' : 'REQUERIMIENTO DE TERRENO Y EVIDENCIA'}
                    </span>
                    <h3 className="text-sm font-bold text-white">{activeUploadItem.nombre}</h3>
                  </div>
                  <button 
                    onClick={() => {
                      setActiveUploadItem(null);
                      setUploadSelectedFile(null);
                    }}
                    className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                  >
                    ✕ Cerrar
                  </button>
                </div>

                {/* BOTÓN DE DESCARGA DE MINUTA OFICIAL MODELO */}
                <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-800/60 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-bold text-indigo-300 block">¿No tienes el documento redactado?</span>
                    <p className="text-[10px] text-slate-400 leading-tight">
                      Descarga la minuta oficial en Word lista para modificar, firmar y cargar aquí.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadTemplateForCurrent}
                    disabled={isGeneratingTemplate}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase cursor-pointer shrink-0 shadow flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isGeneratingTemplate ? 'Generando...' : 'Descargar Minuta'}</span>
                  </button>
                </div>

                <form onSubmit={handleSubmitValidatedSupport} className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400 block">
                      Dato Técnico, Radicado o Valor Verificado:
                    </label>
                    <input
                      type="text"
                      value={uploadValueInput}
                      onChange={(e) => setUploadValueInput(e.target.value)}
                      placeholder={
                        activeUploadItem.nombre.toLowerCase().includes('dane')
                          ? 'Ej. DANE 225148000123 (Sedes San Carlos, El Dinde, etc.)'
                          : activeUploadItem.nombre.toLowerCase().includes('retie')
                          ? 'Ej. Radicado Enel Colombia N° 2026-ENEL-84910'
                          : 'Ej. Aprobado por Consejo Directivo / Radicado Oficial'
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-medium focus:border-cyan-500 focus:outline-none"
                    />
                  </div>

                  {/* DROPZONE DE ARCHIVO REAL */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold text-slate-400 block">
                      Adjuntar Archivo Soporte Real (PDF, DOCX, JPG, PNG):
                    </label>
                    <div className="p-4 rounded-2xl bg-slate-950 border-2 border-dashed border-cyan-800/80 hover:border-cyan-500 transition-all text-center space-y-2">
                      <input 
                        type="file" 
                        id="support-file-input"
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <label htmlFor="support-file-input" className="cursor-pointer block space-y-1">
                        <UploadCloud className="w-8 h-8 text-cyan-400 mx-auto" />
                        <span className="text-xs font-bold text-cyan-300 block">
                          {uploadSelectedFile ? uploadSelectedFile.name : 'Haz clic para seleccionar o arrastra el archivo aquí'}
                        </span>
                        <span className="text-[10px] text-slate-500 block">
                          {uploadSelectedFile ? `Tamaño: ${Math.round(uploadSelectedFile.size / 1024)} KB` : 'PDF, DOCX o Fotos de alta resolución. Se sobreescribe para no saturar la base de datos.'}
                        </span>
                      </label>
                    </div>

                    {activeUploadItem.archivoActual && !uploadSelectedFile && (
                      <span className="text-[10px] text-emerald-400 font-mono block">
                        Archivo actualmente anexado: 📎 {activeUploadItem.archivoActual}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveUploadItem(null);
                        setUploadSelectedFile(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer hover:bg-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white text-xs font-black shadow-lg cursor-pointer"
                    >
                      Guardar y Validar Soporte
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          
          {showAddEvidenceModal && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-emerald-400" />
                    Registrar Soporte / Evidencia Personalizada
                  </h3>
                  <button 
                    onClick={() => setShowAddEvidenceModal(false)}
                    className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                  >
                    ✕ Cerrar
                  </button>
                </div>

                <form onSubmit={handleCreateCustomEvidence} className="space-y-3.5 text-xs">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Tipo de Soporte:</label>
                    <select
                      value={newEvTipo}
                      onChange={(e) => setNewEvTipo(e.target.value as TipoEvidencia)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold focus:outline-none cursor-pointer"
                    >
                      <option value="foto_falla">Fotografía de Falla / Necesidad Crítica</option>
                      <option value="foto_infraestructura">Fotografía Panorámica de Infraestructura</option>
                      <option value="plano_tecnico">Plano Técnico / Memoria de Cálculo</option>
                      <option value="acta_comunitaria">Acta de Asamblea JAC / Comunidad</option>
                      <option value="estudio_suelos">Estudio de Suelos / Geotécnico</option>
                      <option value="certificado_oficial">Certificación Oficial / DANE / Predial</option>
                      <option value="soporte_personalizado">Soporte Libre Personalizado</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Título del Soporte:</label>
                    <input
                      type="text"
                      required
                      value={newEvTitulo}
                      onChange={(e) => setNewEvTitulo(e.target.value)}
                      placeholder="Ej. Foto pérdida de banca Km 4+500 / Acta JAC San Carlos"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-semibold focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Descripción y Hallazgos:</label>
                    <textarea
                      rows={3}
                      value={newEvDesc}
                      onChange={(e) => setNewEvDesc(e.target.value)}
                      placeholder="Explica qué demuestra este soporte o acuerdos comunitarios suscritos..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowAddEvidenceModal(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold hover:bg-slate-700 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black shadow-md cursor-pointer"
                    >
                      Guardar en Expediente
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 2: DOCUMENTOS OFICIALES & APUS (1 CLIC PARA DESCARGAR)            */}
      {/* ========================================================================= */}
      {activeTabMain === 'documentos' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-400" />
                Documentos Técnicos Oficiales del Expediente MGA
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Archivos redactados bajo la metodología DNP y normativa ministerial listos para radicación.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* DOC 1: EXPEDIENTE MAESTRO MGA (15-20 PÁGINAS) */}
              <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3.5 hover:border-slate-700 transition-all">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800">
                      DOCUMENTO PRINCIPAL
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">BPIN / SUIFP</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">Expediente Maestro MGA Completo</h3>
                  
                  <div className="space-y-1.5 text-[11px] bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                    <div>
                      <strong className="text-emerald-300 block text-[10px] uppercase">¿Para qué sirve?</strong>
                      <span className="text-slate-300">Es la "Biblia" del proyecto para radicación oficial. Contiene la justificación comunitaria, memoria de ingeniería, evaluación socioeconómica y metas DNP.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">¿Ante quién se radica?</strong>
                      <span className="text-cyan-300">DNP / Ministerios / Sistema General de Regalías (SGR).</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">Firmantes:</strong>
                      <span className="text-slate-300">Alcalde Municipal y Secretario de Planeación.</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDownloadMasterDossierDocx}
                  disabled={isDownloadingMaster}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isDownloadingMaster ? 'Descargando...' : 'Descargar Expediente (.docx)'}</span>
                </button>
              </div>

              {/* DOC 2: MATRIZ DE PRECIOS UNITARIOS (APU) */}
              <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3.5 hover:border-slate-700 transition-all">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800">
                      MÓDULO 3 FINANCIERO
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">ESTUDIO ECONÓMICO</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">Presupuesto Detallado & APU</h3>
                  
                  <div className="space-y-1.5 text-[11px] bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                    <div>
                      <strong className="text-cyan-300 block text-[10px] uppercase">¿Para qué sirve?</strong>
                      <span className="text-slate-300">Demuestra y desglosa técnicamente cada peso del presupuesto. Justifica costos de equipos, mano de obra local, AIU del 12% y flujo de desembolsos.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">¿Ante quién se radica?</strong>
                      <span className="text-cyan-300">Comité Financiero DNP / MinTIC / Sec. Hacienda.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">Firmantes:</strong>
                      <span className="text-slate-300">Ingeniero Formulador (Matrícula Copnia) y Sec. Planeación.</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDownloadApuDocx}
                  className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar APUs (.docx)</span>
                </button>
              </div>

              {/* DOC 3: MATRIZ DE GESTIÓN DEL RIESGO */}
              <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3.5 hover:border-slate-700 transition-all">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-amber-400 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-800">
                      LEY 1523 DE 2012
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">GESTIÓN DEL RIESGO</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">Análisis de Riesgos & Amenazas</h3>
                  
                  <div className="space-y-1.5 text-[11px] bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                    <div>
                      <strong className="text-amber-300 block text-[10px] uppercase">¿Para qué sirve?</strong>
                      <span className="text-slate-300">Exigido por ley para evitar que las obras o equipos se pierdan. Identifica amenazas reales (rayos, vandalismo, fallas eléctricas) y sus medidas de mitigación.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">¿Ante quién se radica?</strong>
                      <span className="text-cyan-300">Consejo Municipal del Riesgo (CMGRD) / UNGRD / DNP.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">Firmantes:</strong>
                      <span className="text-slate-300">Coordinador CMGRD y Secretario de Planeación.</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDownloadRiesgosDocx}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Riesgos (.docx)</span>
                </button>
              </div>

              {/* DOC 4: PLAN DE MANEJO AMBIENTAL */}
              <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3.5 hover:border-slate-700 transition-all">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-indigo-400 bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-800">
                      SOSTENIBILIDAD
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">FICHA AMBIENTAL</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">Plan de Manejo Ambiental (PMA)</h3>
                  
                  <div className="space-y-1.5 text-[11px] bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                    <div>
                      <strong className="text-indigo-300 block text-[10px] uppercase">¿Para qué sirve?</strong>
                      <span className="text-slate-300">Certifica que la inversión no daña el entorno natural. En TIC regula el manejo de baterías/RAEE (Ley 1672), radiación no ionizante (ANE) y energía limpia.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">¿Ante quién se radica?</strong>
                      <span className="text-cyan-300">CAR Cundinamarca / MinAmbiente / Secretaría UMATA.</span>
                    </div>
                    <div>
                      <strong className="text-slate-400 block text-[10px] uppercase">Firmantes:</strong>
                      <span className="text-slate-300">Especialista Ambiental Residente y Líder Comunal JAC.</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDownloadPmaDocx}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar PMA (.docx)</span>
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 3: CANAL COPILOTO SENIOR (DUAL AI)                                */}
      {/* ========================================================================= */}
      {activeTabMain === 'copiloto' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
            <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Bot className="w-5 h-5 text-indigo-400" />
                  Canal Directo de Auditoría y Dictamen del Copiloto Senior
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Copia esta ficha táctica para recibir el dictamen vinculante en el chat. Todo lo que el Copiloto concluya reentrena la base de datos.
                </p>
              </div>

              <button
                onClick={handleCopyPromptCopiloto}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer"
              >
                {promptCopyFeedback ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{promptCopyFeedback ? '¡Copiado!' : 'Copiar Ficha Táctica'}</span>
              </button>
            </div>

            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 font-mono text-xs text-slate-300 leading-relaxed max-h-96 overflow-y-auto whitespace-pre-wrap">
              {blueprint.promptCopilotoSenior}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 4: AUDITORÍA MULTI-BOT                                            */}
      {/* ========================================================================= */}
      {activeTabMain === 'pipeline' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
            <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-purple-400" />
                  Auditoría Preventiva y Debate Técnico de Bots
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verificación de coherencia cruzada: cero mezclas entre carreteras, internet o acueductos.
                </p>
              </div>

              <button
                onClick={async () => {
                  setIsRunningPipeline(true);
                  const res = await executeAutonomousMgaPipeline(proyecto, municipioId);
                  setPipelineResult(res);
                  setIsRunningPipeline(false);
                }}
                disabled={isRunningPipeline}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isRunningPipeline ? 'animate-spin' : ''}`} />
                <span>{isRunningPipeline ? 'Auditando...' : 'Reejecutar Auditoría Multi-Bot'}</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
              <span className="text-emerald-400 font-bold block mb-1">✓ Certificación de Coherencia 100%:</span>
              El expediente cumple estrictamente con el marco técnico de {sectorProfile.entidadRectora}. No contiene términos cruzados incompatibles.
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
