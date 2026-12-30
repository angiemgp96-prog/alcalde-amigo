import React, { useState, useEffect } from 'react';
import { ActiveTab, CitizenNeed, CitizenLead, BaseProposal, GreenApiMessage, SupabaseConfig } from './types';
import { HeaderBar } from './components/HeaderBar';
import { RamitosChatView } from './components/RamitosChatView';
import { CitizenVoiceView } from './components/CitizenVoiceView';
import { GreenApiCrmView } from './components/GreenApiCrmView';
import { CopilotoAlcaldiaView } from './components/CopilotoAlcaldiaView';
import { CentroMandoView } from './components/CentroMandoView';
import { LicitaProView } from './components/LicitaProView';
import { AuditorRealView } from './components/AuditorRealView';
import { ControlCiudadanoView } from './components/ControlCiudadanoView';
import { TerritorySelection, TerritoryAuditResult } from './services/openDataAudit';
import { speechEngine } from './services/speechEngine';
import {
  getCitizenNeeds,
  fetchCitizenNeedsFromSupabase,
  saveCitizenNeed,
  getCitizenLeads,
  saveCitizenLead,
  getBaseProposals,
  getProyectosCopilotoFromSupabase,
  saveOrUpdateProyectoCopiloto,
  getGreenApiMessages,
  getSavedSupabaseConfig
} from './services/api';

export function App() {
  const getDirectAccessFromUrl = (): 'guaduas' | 'caparrapi' | null => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const acceso = (params.get('acceso') || '').toLowerCase().trim();
      if (acceso === 'caparrapi') return 'caparrapi';
      if (acceso === 'guaduas') return 'guaduas';
    }
    return null;
  };

  const directAccessMuni = getDirectAccessFromUrl();
  const isDirectLinkLocked = directAccessMuni !== null;

  // Detección inicial de municipio desde la URL o LocalStorage
  const getInitialMunicipio = (): 'guaduas' | 'caparrapi' => {
    if (directAccessMuni) return directAccessMuni;
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path.includes('caparrapi')) return 'caparrapi';
      if (path.includes('guaduas')) return 'guaduas';
      const stored = localStorage.getItem('ialcaldia_active_municipio');
      if (stored === 'caparrapi' || stored === 'guaduas') return stored;
    }
    return 'caparrapi'; // Default a Caparrapí para máxima riqueza de inteligencia
  };

  const [municipioId, setMunicipioId] = useState<'guaduas' | 'caparrapi'>(getInitialMunicipio);
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');

  // Silenciar voz del bot siempre que no esté abierto el chat
  useEffect(() => {
    speechEngine.setVoiceEnabled(activeTab === 'chat');
  }, [activeTab]);
  const [needs, setNeeds] = useState<CitizenNeed[]>([]);
  const [leads, setLeads] = useState<CitizenLead[]>([]);
  const [proposals, setProposals] = useState<BaseProposal[]>(getBaseProposals());
  const [messages, setMessages] = useState<GreenApiMessage[]>([]);
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(getSavedSupabaseConfig());
  const [selectedProposal, setSelectedProposal] = useState<BaseProposal | null>(null);
  const [activeTerritory, setActiveTerritory] = useState<TerritorySelection>({
    scope: 'municipio',
    departamento: 'Cundinamarca',
    municipio: municipioId === 'caparrapi' ? 'Caparrapí' : 'Guaduas',
    codigoDane: municipioId === 'caparrapi' ? '25148' : '25320'
  });
  const [cachedAudit, setCachedAudit] = useState<TerritoryAuditResult | null>(null);

  // MODO SECRETO ADMINISTRADOR ("0777") - Nunca se activa por link directo
  const [isSecretAdminUnlocked, setIsSecretAdminUnlocked] = useState<boolean>(false);
  const [showSecretToast, setShowSecretToast] = useState<boolean>(false);
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);

  useEffect(() => {
    let keyBuffer = '';
    const handleKeyDown = (e: KeyboardEvent) => {
      keyBuffer += e.key;
      if (keyBuffer.length > 20) keyBuffer = keyBuffer.slice(-20);

      if (keyBuffer.endsWith('0777')) {
        setIsSecretAdminUnlocked(true);
        setShowSecretToast(true);
        setTimeout(() => setShowSecretToast(false), 4500);
        keyBuffer = '';
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Carga inicial de datos
  useEffect(() => {
    setNeeds(getCitizenNeeds(municipioId));
    fetchCitizenNeedsFromSupabase(municipioId).then((loaded) => {
      if (loaded && loaded.length > 0) {
        setNeeds(loaded);
      }
    });
    setLeads(getCitizenLeads());
    setMessages(getGreenApiMessages());
    setProposals(getBaseProposals(municipioId));

    getProyectosCopilotoFromSupabase().then((loaded) => {
      if (loaded && loaded.length > 0) {
        setProposals(loaded);
      }
    });
  }, [municipioId]);

  const handleSelectMunicipio = (newMun: 'guaduas' | 'caparrapi') => {
    setMunicipioId(newMun);
    localStorage.setItem('ialcaldia_active_municipio', newMun);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${newMun}`);
    }
  };

  // Sincronización instantánea con Supabase al abrir la pestaña Voz del Pueblo
  useEffect(() => {
    if (activeTab === 'escucha') {
      fetchCitizenNeedsFromSupabase(municipioId).then((loaded) => {
        if (loaded && loaded.length > 0) {
          setNeeds(loaded);
        }
      });
    }
  }, [activeTab, municipioId]);

  const handleSaveNeed = async (
    needData: Omit<CitizenNeed, 'id' | 'fechaReporte' | 'votosApoyo'>,
    leadData?: Omit<CitizenLead, 'id' | 'fechaRegistro' | 'estadoNotificacion'>
  ) => {
    if (leadData) {
      await saveCitizenLead(leadData);
      setLeads(getCitizenLeads());
    }
    await saveCitizenNeed(needData);
    const updated = await fetchCitizenNeedsFromSupabase(municipioId);
    setNeeds(updated && updated.length > 0 ? updated : getCitizenNeeds(municipioId));
  };

  const handleUpdateProposal = async (updated: BaseProposal) => {
    setProposals((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await saveOrUpdateProyectoCopiloto(updated);
  };

  const handleAddProposal = async (newProp: BaseProposal) => {
    setProposals((prev) => [newProp, ...prev]);
    await saveOrUpdateProyectoCopiloto(newProp);
  };

  const handleMessageSent = () => {
    setMessages(getGreenApiMessages());
  };

  return (
    <div className="min-h-screen bg-[#0a0f1d] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* Notificación Segura de Estado Administrativo (Cero exposición de credenciales) */}
      {showSecretToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 text-emerald-300 border border-emerald-500/50 shadow-2xl px-4 py-3 rounded-2xl flex items-center space-x-3 backdrop-blur-xl animate-fadeIn">
          <span className="text-xl">{isSecretAdminUnlocked ? '🛡️' : '🔒'}</span>
          <div>
            <p className="text-xs font-bold text-white">Sesión Administrativa {isSecretAdminUnlocked ? 'Habilitada' : 'Cerrada'}</p>
            <p className="text-[10px] text-slate-400">Credenciales institucionales autorizadas</p>
          </div>
        </div>
      )}

      {/* Header Bar siempre visible con navegación completa y selector de Sede */}
      <HeaderBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isConnectedDb={supabaseConfig.isConnected}
        needsCount={needs.length}
        isSecretAdminUnlocked={isSecretAdminUnlocked}
        showAdminModal={showAdminModal}
        setShowAdminModal={setShowAdminModal}
        onUnlockSecretAdmin={(unlocked) => {
          setIsSecretAdminUnlocked(unlocked);
          if (!unlocked && ['radiografia', 'auditoria', 'politicas', 'mga', 'speech', 'territorio', 'gira', 'veredas', 'licitaciones'].includes(activeTab)) {
            setActiveTab('chat');
          }
        }}
        municipioId={municipioId}
        onSelectMunicipio={isDirectLinkLocked ? () => {} : handleSelectMunicipio}
        isTerritoryLocked={isDirectLinkLocked}
      />

      {/* Main Content Area */}
      <main className={`flex-1 w-full mx-auto ${activeTab === 'chat' ? 'overflow-hidden' : 'pb-12'}`}>
        {/* MÓDULOS DE INTELIGENCIA TERRITORIAL, SECOP II, MGA Y ELECCIONES */}
        {['radiografia', 'politicas', 'mga', 'speech', 'territorio', 'gira', 'veredas'].includes(activeTab) && (
          <CentroMandoView
            municipioId={municipioId}
            currentTab={activeTab}
            onTabChange={(tab) => setActiveTab(tab as ActiveTab)}
            citizenNeeds={needs}
            secopAudit={cachedAudit}
          />
        )}

        {activeTab === 'auditoria' && (
          <AuditorRealView
            activeTerritory={activeTerritory}
            cachedAudit={cachedAudit}
            isTerritoryLocked={isDirectLinkLocked}
            canExportReports={isSecretAdminUnlocked}
            onChangeTerritory={(t, audit) => {
              if (!isDirectLinkLocked) {
                setActiveTerritory(t);
              }
              setCachedAudit(audit);
            }}
          />
        )}

        {activeTab === 'control' && (
          <ControlCiudadanoView
            activeTerritory={activeTerritory}
            cachedAudit={cachedAudit}
            canExportReports={isSecretAdminUnlocked}
          />
        )}

        {/* MÓDULO CHAT: COPILOTO CIUDADANO (CAPARRAPÍ) / RAMITOS (GUADUAS) */}
        {activeTab === 'chat' && (
          <RamitosChatView
            onSaveNeed={handleSaveNeed}
            onOpenFullPlan={() => setActiveTab('mga')}
            onOpenMenu={(tab) => setActiveTab(tab)}
            isSecretAdminUnlocked={isSecretAdminUnlocked}
            municipioId={municipioId}
          />
        )}

        {/* MÓDULO VOZ DEL PUEBLO */}
        {activeTab === 'escucha' && (
          <div className="max-w-7xl mx-auto px-4 py-8">
            <CitizenVoiceView
              needs={needs}
              onSaveNeed={handleSaveNeed}
              municipioId={municipioId}
            />
          </div>
        )}

        {/* MÓDULO CRM GREEN API */}
        {activeTab === 'crm' && (
          <div className="max-w-7xl mx-auto px-4 py-8">
            <GreenApiCrmView
              leads={leads}
              messages={messages}
              onMessageSent={handleMessageSent}
              municipioId={municipioId}
            />
          </div>
        )}

        {/* MÓDULO COPILOTO ALCALDÍA */}
        {activeTab === 'copiloto' && (
          <div className="py-4 sm:py-6 px-2">
            <CopilotoAlcaldiaView
              proposals={proposals}
              selectedProposal={selectedProposal}
              onSelectProposal={setSelectedProposal}
              onAddProposal={handleAddProposal}
              onUpdateProposal={handleUpdateProposal}
              isSecretAdminUnlocked={isSecretAdminUnlocked}
              municipioId={municipioId}
            />
          </div>
        )}

        {/* MÓDULO LICITAPRO SAAS - LICITACIONES PÚBLICAS SECOP II */}
        {activeTab === 'licitaciones' && (
          <div className="max-w-7xl mx-auto px-2 sm:px-6 py-6">
            <LicitaProView />
          </div>
        )}
      </main>

      {/* FOOTER DISCRETO CON ACCESO ADMINISTRATIVO */}
      <footer className="py-2.5 px-4 sm:px-6 border-t border-slate-900 bg-[#060a14] flex items-center justify-between text-[11px] text-slate-600 select-none shrink-0">
        <div className="flex items-center gap-2">
          <span>iAlcaldía © 2026</span>
          <span className="text-slate-700">•</span>
          <span className="capitalize text-slate-500">{municipioId}</span>
        </div>
        <button
          onClick={() => setShowAdminModal(true)}
          className="text-slate-600 hover:text-slate-400 transition-colors text-[11px] font-medium cursor-pointer"
          title="Acceso administrativo"
        >
          Acceso Admin
        </button>
      </footer>
    </div>
  );
}

export default App;
