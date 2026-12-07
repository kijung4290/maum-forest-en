import React, { useMemo, useRef, useState } from 'react';
import { AppViewMode, CaseRecord } from './types/case';
import { PRESET_CASES } from './data/presets';
import { GenogramCanvas } from './components/GenogramCanvas';
import { EcomapCanvas } from './components/EcomapCanvas';
import { VillageCanvas } from './components/VillageCanvas';
import { UnifiedSelection } from './components/InspectorPanel';
import {
  ANIMAL_SPECIES_META,
  ECO_CATEGORY_META,
  ECO_RELATION_META,
  EMOTIONAL_RELATION_META,
  ENERGY_FLOW_META,
} from './utils/constants';
import { renderCharacterPortrait3D } from './village/portraitRenderer';
import { soundEngine } from './utils/sound';
import { Building2, GitFork, Heart, Network, PanelRight, Trees, User } from 'lucide-react';

interface ExportedViewerPayload {
  caseData: CaseRecord;
  initialView?: AppViewMode;
}

declare global {
  interface Window {
    __MAUM_EXPORT_PAYLOAD__?: ExportedViewerPayload;
  }
}

export function ViewerApp() {
  const payload = window.__MAUM_EXPORT_PAYLOAD__;
  const caseData = payload?.caseData || PRESET_CASES[0];
  const [viewMode, setViewMode] = useState<AppViewMode>(payload?.initialView || 'genogram');
  const [selection, setSelection] = useState<UnifiedSelection>(() => {
    const ct = caseData.people.find((p) => p.isClient) || caseData.people[0];
    return ct ? { kind: 'person', id: ct.id } : null;
  });
  const [showRightPanel, setShowRightPanel] = useState(true);

  const genogramSvgRef = useRef<SVGSVGElement | null>(null);
  const ecomapSvgRef = useRef<SVGSVGElement | null>(null);
  const villageCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const noopChange = () => {};

  const portraits = useMemo(() => {
    const map = new Map<string, string>();
    caseData.people.forEach((p) => {
      const url = renderCharacterPortrait3D(p, 0.22);
      if (url) map.set(p.id, url);
    });
    return map;
  }, [caseData.people]);

  const selectedPerson =
    selection?.kind === 'person'
      ? caseData.people.find((p) => p.id === selection.id) || null
      : null;

  const selectedEco =
    selection?.kind === 'ecoSystem'
      ? caseData.ecoSystems.find((s) => s.id === selection.id) || null
      : null;

  return (
    <div className="flex flex-col w-screen h-screen bg-ac-cream text-ac-ink overflow-hidden">
      {/* Exact same cozy top bar as MaumForest desktop app */}
      <header className="no-print h-14 shrink-0 px-4 flex items-center justify-between bg-[#FFFDF7] border-b-2 border-[#E6D7BD] shadow-sm z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#62C379] to-[#3B9A53] flex items-center justify-center shadow-ac-sm text-lg shrink-0">
            🌿
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-black tracking-tight text-[#3E2F20] truncate">
                Maum Forest · {caseData.title}
              </h1>
              <span className="px-1.5 py-0.5 rounded-full bg-[#E9FBF0] text-[#2F844B] text-[10px] font-extrabold shrink-0">
                Interactive Viewer
              </span>
            </div>
            <p className="text-[10.5px] font-semibold text-[#8C7A66] leading-none truncate">
              Case #{caseData.caseNumber} · Worker: {caseData.workerName} · Updated {caseData.updatedAt}
            </p>
          </div>
        </div>

        {/* Exact same 3 Main View Switcher Tabs */}
        <nav className="flex items-center gap-1.5 bg-[#F4EAD5] p-1 rounded-full border border-[#E2D3B8] shrink-0">
          <button
            onClick={() => {
              soundEngine.playPop();
              setViewMode('genogram');
            }}
            className={`ac-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold transition-all ${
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
            className={`ac-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold transition-all ${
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
            className={`ac-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'village'
                ? 'bg-gradient-to-r from-[#58B970] to-[#43A35B] text-white shadow-ac-sm'
                : 'text-[#4C7A58] hover:bg-white/60'
            }`}
          >
            <Trees className="w-3.5 h-3.5" />
            3D Clay Village ✨
          </button>
        </nav>

        <button
          onClick={() => setShowRightPanel((v) => !v)}
          className="p-2 rounded-xl hover:bg-[#FAF2E1] text-[#7D664E]"
          title="Toggle Case Details Panel"
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <main className="flex-1 min-w-0 p-3 flex flex-col overflow-hidden">
          {viewMode === 'genogram' && (
            <GenogramCanvas
              caseData={caseData}
              selection={
                selection &&
                (selection.kind === 'person' ||
                  selection.kind === 'familyLink' ||
                  selection.kind === 'emotionalLink')
                  ? selection
                  : null
              }
              onSelect={setSelection}
              onChangeCase={noopChange}
              svgRef={genogramSvgRef}
              readOnly
            />
          )}

          {viewMode === 'ecomap' && (
            <EcomapCanvas
              caseData={caseData}
              selection={
                selection &&
                (selection.kind === 'ecoSystem' ||
                  selection.kind === 'ecoLink' ||
                  selection.kind === 'person')
                  ? selection
                  : null
              }
              onSelect={setSelection}
              onChangeCase={noopChange}
              svgRef={ecomapSvgRef}
              readOnly
            />
          )}

          {viewMode === 'village' && (
            <VillageCanvas
              caseData={caseData}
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

        {/* Read-only Case & Relationship Inspector Sidebar */}
        {showRightPanel && (
          <aside className="no-print w-80 shrink-0 h-full bg-[#FFFDF7] border-l-2 border-[#E6D7BD] overflow-y-auto p-4 space-y-4">
            <div className="bg-[#FAF4E8] p-3 rounded-xl border border-[#E8DBC2]">
              <div className="text-xs font-extrabold text-[#5C4936] mb-1">📋 Case Summary</div>
              <p className="text-[11.5px] leading-relaxed text-[#65523E]">
                {caseData.summary || 'No case summary entered.'}
              </p>
            </div>

            {selectedPerson && (
              <div className="bg-[#F2FAF3] p-3 rounded-xl border border-[#CBE7D0] space-y-2.5">
                <div className="flex items-center gap-2.5">
                  {portraits.get(selectedPerson.id) ? (
                    <img
                      src={portraits.get(selectedPerson.id)}
                      alt={selectedPerson.name}
                      className="w-14 h-14 rounded-2xl bg-[#E8F4F7] border-2 border-white shadow-ac-sm object-contain shrink-0"
                    />
                  ) : (
                    <span className="text-2xl">{ANIMAL_SPECIES_META[selectedPerson.species].emoji}</span>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#2B5838] flex items-center gap-1">
                      <span>{selectedPerson.name}</span>
                      {selectedPerson.isClient && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#E07A2F] text-white text-[9.5px] font-extrabold">
                          CT
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-[#53785C]">
                      {selectedPerson.role}
                      {selectedPerson.age !== undefined ? ` · Age ${selectedPerson.age}` : ''}
                      {selectedPerson.livesInHousehold ? ' · Household' : ''}
                      {selectedPerson.isDeceased ? ' · Deceased' : ''}
                    </div>
                  </div>
                </div>

                {selectedPerson.notes && (
                  <p className="text-[11px] leading-relaxed text-[#46684E] bg-white/80 p-2 rounded-lg border border-[#D7ECDC]">
                    {selectedPerson.notes}
                  </p>
                )}

                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#3B6B47]">
                    <Heart className="w-3 h-3 text-ac-coral" />
                    Emotional Relationships
                  </div>
                  {caseData.emotionalLinks
                    .filter((l) => l.sourceId === selectedPerson.id || l.targetId === selectedPerson.id)
                    .map((link) => {
                      const otherId =
                        link.sourceId === selectedPerson.id ? link.targetId : link.sourceId;
                      const other = caseData.people.find((p) => p.id === otherId);
                      const meta = EMOTIONAL_RELATION_META[link.type];
                      if (!other) return null;
                      return (
                        <div
                          key={link.id}
                          onClick={() => setSelection({ kind: 'person', id: other.id })}
                          className="cursor-pointer flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#DCEEE0] hover:border-[#58B970] text-[11px]"
                        >
                          <span className="font-bold text-ac-ink">
                            {other.name} ({other.role})
                          </span>
                          <span className="font-extrabold" style={{ color: meta.color }}>
                            {link.label || meta.shortLabel}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {selectedEco && (
              <div className="bg-[#FFF9EB] p-3 rounded-xl border border-[#EBD6A0] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{ECO_CATEGORY_META[selectedEco.category].emoji}</span>
                  <div>
                    <div className="text-xs font-extrabold text-[#5C4114]">{selectedEco.name}</div>
                    <div className="text-[10.5px] text-[#856A3A]">
                      {ECO_CATEGORY_META[selectedEco.category].label}
                      {selectedEco.contact ? ` · ${selectedEco.contact}` : ''}
                    </div>
                  </div>
                </div>
                {selectedEco.notes && (
                  <p className="text-[11px] text-[#6E5528] bg-white/80 p-2 rounded-lg">
                    {selectedEco.notes}
                  </p>
                )}
                {caseData.ecoLinks
                  .filter((l) => l.systemId === selectedEco.id)
                  .map((l) => (
                    <div
                      key={l.id}
                      className="text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#EFE0B8] flex items-center justify-between"
                    >
                      <span className="font-bold">
                        {l.targetType === 'family'
                          ? 'Whole Family'
                          : caseData.people.find((p) => p.id === l.personId)?.name || 'Person'}
                      </span>
                      <span className="font-bold" style={{ color: ECO_RELATION_META[l.relationType].color }}>
                        {ENERGY_FLOW_META[l.energyFlow].arrow} {l.label || ECO_RELATION_META[l.relationType].label.split('·')[0]}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            {/* Family Roster */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-ac-ink mb-2">
                <User className="w-3.5 h-3.5 text-ac-leaf" />
                Family Members ({caseData.people.length})
              </div>
              <div className="space-y-1.5">
                {caseData.people.map((p) => {
                  const active = selection?.kind === 'person' && selection.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelection({ kind: 'person', id: p.id })}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-[#EAF9EE] border-[#58B970]'
                          : 'bg-white border-[#EAE0CF] hover:border-[#CBB695]'
                      }`}
                    >
                      {portraits.get(p.id) ? (
                        <img
                          src={portraits.get(p.id)}
                          alt={p.name}
                          className="w-7 h-7 rounded-full bg-[#EAF5F7] object-contain shrink-0"
                        />
                      ) : (
                        <span>{ANIMAL_SPECIES_META[p.species].emoji}</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-ac-ink truncate">
                          {p.name} <span className="font-semibold text-[#8C7A66]">({p.role})</span>
                        </div>
                      </div>
                      {p.isClient && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#FFF2CC] text-[#8A5A12] text-[9.5px] font-extrabold">
                          CT
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* External Systems Roster */}
            {caseData.ecoSystems.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-ac-ink mb-2">
                  <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  External Systems ({caseData.ecoSystems.length})
                </div>
                <div className="space-y-1.5">
                  {caseData.ecoSystems.map((sys) => {
                    const active = selection?.kind === 'ecoSystem' && selection.id === sys.id;
                    return (
                      <button
                        key={sys.id}
                        onClick={() => setSelection({ kind: 'ecoSystem', id: sys.id })}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left text-xs font-bold transition-all ${
                          active
                            ? 'bg-[#FFF5DC] border-[#E0A93E]'
                            : 'bg-white border-[#EAE0CF] hover:border-[#CBB695]'
                        }`}
                      >
                        <span>{ECO_CATEGORY_META[sys.category].emoji}</span>
                        <span className="truncate">{sys.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export default ViewerApp;
