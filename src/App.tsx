import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppViewMode, CaseRecord } from './types/case';
import { PRESET_CASES } from './data/presets';
import {
  exportCaseJson,
  importCaseJson,
  loadSavedCases,
  persistCases,
  saveDataUrlPng,
  svgElementToPngDataUrl,
} from './utils/storage';
import { GenogramCanvas } from './components/GenogramCanvas';
import { EcomapCanvas } from './components/EcomapCanvas';
import { VillageCanvas } from './components/VillageCanvas';
import { InspectorPanel, UnifiedSelection } from './components/InspectorPanel';
import { CaseSidebar } from './components/CaseSidebar';
import { ExportModal } from './components/ExportModal';
import { soundEngine } from './utils/sound';
import {
  Camera,
  DownloadCloud,
  FileText,
  GitFork,
  Network,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Sparkles,
  Trees,
} from 'lucide-react';
import type { UpdateStatusPayload } from './types/electron';

export function App() {
  const [cases, setCases] = useState<CaseRecord[]>(() => structuredClone(PRESET_CASES));
  const [activeCaseId, setActiveCaseId] = useState<string>(PRESET_CASES[0].id);
  const [viewMode, setViewMode] = useState<AppViewMode>('village');
  const [selection, setSelection] = useState<UnifiedSelection>(null);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightInspector, setShowRightInspector] = useState(true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [appVersion, setAppVersion] = useState<string>('1.2.0');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusPayload>({ state: 'idle' });

  const genogramSvgRef = useRef<SVGSVGElement | null>(null);
  const ecomapSvgRef = useRef<SVGSVGElement | null>(null);
  const villageCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  // Load persisted cases from Electron userData / localStorage on startup
  useEffect(() => {
    loadSavedCases().then((saved) => {
      if (saved.length > 0) {
        setCases(saved);
        setActiveCaseId(saved[0].id);
      }
      setLoaded(true);
    });
  }, []);

  // Connect to Electron Auto-Updater & App Version
  useEffect(() => {
    if (!window.electronAPI) return;
    window.electronAPI.getVersion?.().then((v) => v && setAppVersion(v));
    const unsubscribe = window.electronAPI.onUpdateStatus?.((status) => {
      setUpdateStatus(status);
      if (status.state === 'not-available' && status.message) {
        showToast(status.message);
      } else if (status.state === 'downloaded') {
        soundEngine.playHeart();
      }
    });
    return () => {
      unsubscribe?.();
    };
  }, []);

  const handleCheckUpdate = async () => {
    soundEngine.playPop();
    if (!window.electronAPI?.checkForUpdates) {
      showToast('Automatic GitHub updates are supported in the installed desktop app.');
      return;
    }
    setUpdateStatus({ state: 'checking', message: 'Checking for updates...' });
    await window.electronAPI.checkForUpdates();
  };

  // Auto-save whenever cases change (after initial load)
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => {
      persistCases(cases);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [cases, loaded]);

  const activeCase = useMemo(
    () => cases.find((c) => c.id === activeCaseId) || cases[0],
    [cases, activeCaseId]
  );

  const updateActiveCase = (updater: (prev: CaseRecord) => CaseRecord) => {
    setCases((prevList) =>
      prevList.map((item) =>
        item.id === activeCase.id
          ? { ...updater(item), updatedAt: new Date().toISOString().slice(0, 10) }
          : item
      )
    );
  };

  const handleCreateCase = () => {
    soundEngine.playPop();
    const id = `case-${Date.now()}`;
    const newCase: CaseRecord = {
      id,
      title: `New Case ${cases.length + 1}`,
      caseNumber: `2026-CM-${String(cases.length + 1).padStart(3, '0')}`,
      workerName: 'Caseworker',
      updatedAt: new Date().toISOString().slice(0, 10),
      summary: 'Enter a brief case summary and key needs.',
      people: [
        {
          id: `p-${Date.now()}-1`,
          name: 'Alex Morgan',
          role: 'Self (CT)',
          gender: 'male',
          age: 34,
          isClient: true,
          isDeceased: false,
          livesInHousehold: true,
          species: 'dog',
          furColor: '#E9C48C',
          shirtColor: '#68B984',
          traits: [],
          notes: '',
          x: 420,
          y: 280,
        },
      ],
      familyLinks: [],
      emotionalLinks: [],
      ecoSystems: [
        {
          id: `eco-${Date.now()}-1`,
          name: 'Community Welfare Ctr',
          category: 'welfare',
          x: 200,
          y: 170,
          notes: 'Case management support',
        },
      ],
      ecoLinks: [
        {
          id: `ecl-${Date.now()}-1`,
          systemId: `eco-${Date.now()}-1`,
          targetType: 'family',
          relationType: 'strong',
          energyFlow: 'to-family',
          label: 'Case Management',
        },
      ],
    };
    // Ensure link references exact systemId
    newCase.ecoLinks[0].systemId = newCase.ecoSystems[0].id;
    setCases((prev) => [newCase, ...prev]);
    setActiveCaseId(id);
    setSelection({ kind: 'person', id: newCase.people[0].id });
    setViewMode('genogram');
    showToast('New case created.');
  };

  const handleDeleteCase = (id: string) => {
    if (cases.length <= 1) return;
    soundEngine.playPop();
    const remaining = cases.filter((c) => c.id !== id);
    setCases(remaining);
    if (activeCaseId === id) {
      setActiveCaseId(remaining[0].id);
      setSelection(null);
    }
    showToast('Case deleted.');
  };

  const handleExportJson = async () => {
    const ok = await exportCaseJson(activeCase);
    if (ok) showToast('Saved case file (.maum.json).');
  };

  const handleImportJson = async () => {
    const imported = await importCaseJson();
    if (!imported) return;
    setCases((prev) => [imported, ...prev]);
    setActiveCaseId(imported.id);
    setSelection(null);
    soundEngine.playHeart();
    showToast(`Imported case "${imported.title}".`);
  };

  const handleSavePng = async () => {
    try {
      const modeSuffix =
        viewMode === 'genogram' ? 'Genogram' : viewMode === 'ecomap' ? 'Ecomap' : 'Village';
      const fileName = `${activeCase.title}_${modeSuffix}`;

      let dataUrl = '';
      if (viewMode === 'genogram' && genogramSvgRef.current) {
        dataUrl = await svgElementToPngDataUrl(genogramSvgRef.current, 1600, 1040);
      } else if (viewMode === 'ecomap' && ecomapSvgRef.current) {
        dataUrl = await svgElementToPngDataUrl(ecomapSvgRef.current, 1600, 1040);
      } else if (viewMode === 'village' && villageCanvasRef.current) {
        dataUrl = villageCanvasRef.current.toDataURL('image/png');
      }

      if (!dataUrl) return;
      const ok = await saveDataUrlPng(fileName, dataUrl);
      if (ok) {
        soundEngine.playHeart();
        showToast(`Saved ${modeSuffix} PNG image!`);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save PNG image.');
    }
  };

  const handleExportPdf = async () => {
    if (window.electronAPI?.savePdf) {
      const ok = (await window.electronAPI.savePdf(`${activeCase.title}_Report`)).ok;
      if (ok) showToast('Saved PDF report.');
    } else {
      window.print();
    }
  };

  return (
    <div className="flex flex-col w-screen h-screen bg-ac-cream text-ac-ink overflow-hidden">
      {/* Top Cozy Header Bar */}
      <header className="no-print h-14 shrink-0 px-4 flex items-center justify-between bg-[#FFFDF7] border-b-2 border-[#E6D7BD] shadow-sm z-20">
        {/* Left: Brand & Sidebar Toggle */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowLeftSidebar((v) => !v)}
            className="p-2 rounded-xl hover:bg-[#FAF2E1] text-[#7D664E]"
            title="Toggle Case List"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#62C379] to-[#3B9A53] flex items-center justify-center shadow-ac-sm text-lg">
              🌿
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-black tracking-tight text-[#3E2F20]">Maum Forest</h1>
                <button
                  onClick={handleCheckUpdate}
                  title="Check GitHub for latest updates"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#E9FBF0] hover:bg-[#D4F5E0] text-[#2F844B] text-[10px] font-extrabold transition-colors"
                >
                  <span>v{appVersion}</span>
                  <RefreshCw
                    className={`w-2.5 h-2.5 ${updateStatus.state === 'checking' ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>
              <p className="text-[10.5px] font-semibold text-[#8C7A66] leading-none">
                Genogram · Ecomap & Living 3D Village
              </p>
            </div>
          </div>
        </div>

        {/* Center: 3 Main View Switcher Tabs */}
        <nav className="flex items-center gap-1.5 bg-[#F4EAD5] p-1 rounded-full border border-[#E2D3B8]">
          <button
            onClick={() => {
              soundEngine.playPop();
              setViewMode('genogram');
            }}
            className={`ac-pill-btn flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'genogram'
                ? 'bg-white text-[#3B2E22] shadow-ac-sm'
                : 'text-[#7C6954] hover:text-[#3B2E22]'
            }`}
          >
            <GitFork className="w-3.5 h-3.5 text-sky-600" />
            Standard Genogram
          </button>
          <button
            onClick={() => {
              soundEngine.playPop();
              setViewMode('ecomap');
            }}
            className={`ac-pill-btn flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'ecomap'
                ? 'bg-white text-[#3B2E22] shadow-ac-sm'
                : 'text-[#7C6954] hover:text-[#3B2E22]'
            }`}
          >
            <Network className="w-3.5 h-3.5 text-amber-600" />
            Standard Ecomap
          </button>
          <button
            onClick={() => {
              soundEngine.playHeart();
              setViewMode('village');
            }}
            className={`ac-pill-btn flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'village'
                ? 'bg-gradient-to-r from-[#58B970] to-[#43A35B] text-white shadow-ac-sm'
                : 'text-[#4C7A58] hover:bg-white/60'
            }`}
          >
            <Trees className="w-3.5 h-3.5" />
            3D Clay Village ✨
          </button>
        </nav>

        {/* Right: Export & Inspector Toggle */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              soundEngine.playPop();
              setShowExportModal(true);
            }}
            className="ac-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-gradient-to-r from-[#58B970] to-[#3B9A53] text-white hover:brightness-105 shadow-ac-sm"
            title="Export interactive HTML, animated GIF, or HD video"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Animated Export
          </button>
          <button
            onClick={handleSavePng}
            className="ac-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#FFF8E6] border border-[#E6CE95] text-[#7D5614] hover:bg-[#FFEFCA]"
            title="Save current view as high-resolution PNG"
          >
            <Camera className="w-3.5 h-3.5" />
            PNG
          </button>
          <button
            onClick={handleExportPdf}
            className="ac-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FAF2E1]"
            title="Export / Print PDF Report"
          >
            <FileText className="w-3.5 h-3.5 text-ac-leaf" />
            PDF
          </button>
          <button
            onClick={() => setShowRightInspector((v) => !v)}
            className="p-2 rounded-xl hover:bg-[#FAF2E1] text-[#7D664E]"
            title="Toggle Inspector Panel"
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Auto-Update Banner (downloading or ready to restart) */}
      {(updateStatus.state === 'available' ||
        updateStatus.state === 'downloading' ||
        updateStatus.state === 'downloaded') && (
        <div className="no-print px-4 py-2 bg-[#E9FBF0] border-b border-[#B7E4C7] flex items-center justify-between text-xs font-bold text-[#1E6B3A]">
          <div className="flex items-center gap-2">
            <DownloadCloud className="w-4 h-4 shrink-0" />
            <span>{updateStatus.message}</span>
            {updateStatus.state === 'downloading' && updateStatus.percent !== undefined && (
              <div className="w-28 h-2 bg-white rounded-full overflow-hidden border border-[#A3D9B5]">
                <div
                  className="h-full bg-[#48A96B] transition-all"
                  style={{ width: `${updateStatus.percent}%` }}
                />
              </div>
            )}
          </div>
          {updateStatus.state === 'downloaded' && (
            <button
              onClick={() => window.electronAPI?.installUpdate?.()}
              className="ac-pill-btn px-3 py-1 bg-[#368F4D] text-white hover:bg-[#2A753D] shadow-ac-sm text-xs font-extrabold"
            >
              Restart Now to Update
            </button>
          )}
        </div>
      )}

      {/* Main 3-Pane Desktop Layout */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left: Case List Sidebar */}
        {showLeftSidebar && (
          <CaseSidebar
            cases={cases}
            activeCaseId={activeCase.id}
            onSelectCase={(id) => {
              soundEngine.playPop();
              setActiveCaseId(id);
              setSelection(null);
            }}
            onCreateCase={handleCreateCase}
            onDeleteCase={handleDeleteCase}
            onImportCase={handleImportJson}
            onExportCase={handleExportJson}
          />
        )}

        {/* Center: Main Interactive Workspace */}
        <main className="flex-1 min-w-0 p-3 flex flex-col overflow-hidden">
          {viewMode === 'genogram' && (
            <GenogramCanvas
              caseData={activeCase}
              selection={
                selection &&
                (selection.kind === 'person' ||
                  selection.kind === 'familyLink' ||
                  selection.kind === 'emotionalLink')
                  ? selection
                  : null
              }
              onSelect={setSelection}
              onChangeCase={updateActiveCase}
              svgRef={genogramSvgRef}
            />
          )}

          {viewMode === 'ecomap' && (
            <EcomapCanvas
              caseData={activeCase}
              selection={
                selection &&
                (selection.kind === 'ecoSystem' ||
                  selection.kind === 'ecoLink' ||
                  selection.kind === 'person')
                  ? selection
                  : null
              }
              onSelect={setSelection}
              onChangeCase={updateActiveCase}
              svgRef={ecomapSvgRef}
            />
          )}

          {viewMode === 'village' && (
            <VillageCanvas
              caseData={activeCase}
              selection={
                selection && (selection.kind === 'person' || selection.kind === 'ecoSystem')
                  ? selection
                  : null
              }
              onSelect={setSelection}
              canvasRef={villageCanvasRef}
            />
          )}
        </main>

        {/* Right: Contextual Inspector Panel */}
        {showRightInspector && (
          <aside className="no-print w-80 shrink-0 h-full bg-[#FFFDF7] border-l-2 border-[#E6D7BD] overflow-hidden">
            <InspectorPanel
              caseData={activeCase}
              selection={selection}
              onSelect={setSelection}
              onChangeCase={updateActiveCase}
            />
          </aside>
        )}
      </div>

      {/* Animated Export Modal (HTML / GIF / WebM) */}
      {showExportModal && (
        <ExportModal
          caseData={activeCase}
          viewMode={viewMode}
          villageCanvasRef={villageCanvasRef}
          onClose={() => setShowExportModal(false)}
          onToast={showToast}
        />
      )}

      {/* Cozy Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#4A3B2C] text-[#FFF9EC] text-xs font-bold shadow-lg border-2 border-[#8C6D4D]">
          🌿 {toast}
        </div>
      )}
    </div>
  );
}

export default App;
