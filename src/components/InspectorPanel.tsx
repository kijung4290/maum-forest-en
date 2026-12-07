import React from 'react';
import {
  AnimalSpecies,
  CaseRecord,
  EcoCategory,
  EcoLink,
  EcoRelationType,
  EcoSystemNode,
  EmotionalLink,
  EmotionalRelationType,
  EnergyFlow,
  FamilyLink,
  Gender,
  PartnerStatus,
  Person,
} from '../types/case';
import {
  ANIMAL_SPECIES_META,
  ECO_CATEGORY_META,
  ECO_RELATION_META,
  EMOTIONAL_RELATION_META,
  ENERGY_FLOW_META,
  PARTNER_STATUS_META,
  SHIRT_PALETTE,
} from '../utils/constants';
import { soundEngine } from '../utils/sound';
import { renderCharacterPortrait3D } from '../village/portraitRenderer';
import { Plus, Trash2, Sparkles, Heart, Building2, User } from 'lucide-react';

export type UnifiedSelection =
  | { kind: 'person'; id: string }
  | { kind: 'familyLink'; id: string }
  | { kind: 'emotionalLink'; id: string }
  | { kind: 'ecoSystem'; id: string }
  | { kind: 'ecoLink'; id: string }
  | null;

interface InspectorPanelProps {
  caseData: CaseRecord;
  selection: UnifiedSelection;
  onSelect: (sel: UnifiedSelection) => void;
  onChangeCase: (updater: (prev: CaseRecord) => CaseRecord) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  caseData,
  selection,
  onSelect,
  onChangeCase,
}) => {
  // 1. Person Inspector
  if (selection?.kind === 'person') {
    const person = caseData.people.find((p) => p.id === selection.id);
    if (!person) return null;

    const updatePerson = (patch: Partial<Person>) => {
      onChangeCase((prev) => ({
        ...prev,
        people: prev.people.map((p) => (p.id === person.id ? { ...p, ...patch } : p)),
      }));
    };

    const deletePerson = () => {
      soundEngine.playPop();
      onChangeCase((prev) => ({
        ...prev,
        people: prev.people.filter((p) => p.id !== person.id),
        familyLinks: prev.familyLinks.filter(
          (l) => l.fromId !== person.id && l.toId !== person.id
        ),
        emotionalLinks: prev.emotionalLinks.filter(
          (l) => l.sourceId !== person.id && l.targetId !== person.id
        ),
        ecoLinks: prev.ecoLinks.filter((l) => l.personId !== person.id),
      }));
      onSelect(null);
    };

    const myEmotionalLinks = caseData.emotionalLinks.filter(
      (l) => l.sourceId === person.id || l.targetId === person.id
    );

    const quickAddEmotionalLink = (targetId: string, type: EmotionalRelationType) => {
      const newLink: EmotionalLink = {
        id: `el-${Date.now()}`,
        sourceId: person.id,
        targetId,
        type,
        label: EMOTIONAL_RELATION_META[type].shortLabel,
      };
      onChangeCase((prev) => ({
        ...prev,
        emotionalLinks: [...prev.emotionalLinks, newLink],
      }));
      soundEngine.playHeart();
    };

    return (
      <div className="flex flex-col h-full overflow-y-auto p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{ANIMAL_SPECIES_META[person.species].emoji}</span>
            <div>
              <h3 className="text-sm font-extrabold text-ac-ink">Person & Character</h3>
              <p className="text-[11px] text-[#8C7A66]">Changes sync live to Genogram & Village</p>
            </div>
          </div>
          <button
            onClick={deletePerson}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
            title="Delete person"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Basic Info */}
        <div className="space-y-2.5 bg-[#FAF4E8] p-3 rounded-xl border border-[#E8DBC2]">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Name</label>
              <input
                value={person.name}
                onChange={(e) => updatePerson({ name: e.target.value })}
                className="w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Role / Relation</label>
              <input
                value={person.role}
                onChange={(e) => updatePerson({ role: e.target.value })}
                placeholder="e.g. Self (CT), Mother, Grandma"
                className="w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Gender (Symbol)</label>
              <select
                value={person.gender}
                onChange={(e) => updatePerson({ gender: e.target.value as Gender })}
                className="w-full mt-0.5 px-2 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
              >
                <option value="male">□ Male</option>
                <option value="female">○ Female</option>
                <option value="other">◇ Other / Unknown</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Age</label>
              <input
                type="number"
                value={person.age ?? ''}
                onChange={(e) =>
                  updatePerson({ age: e.target.value === '' ? undefined : Number(e.target.value) })
                }
                className="w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <label className="flex items-center gap-1.5 text-xs font-bold text-ac-ink cursor-pointer">
              <input
                type="checkbox"
                checked={person.isClient}
                onChange={(e) => updatePerson({ isClient: e.target.checked })}
                className="accent-[#E07A2F] w-3.5 h-3.5"
              />
              Client (CT)
            </label>
            <label className="flex items-center gap-1.5 text-xs font-bold text-ac-ink cursor-pointer">
              <input
                type="checkbox"
                checked={person.livesInHousehold}
                onChange={(e) => updatePerson({ livesInHousehold: e.target.checked })}
                className="accent-[#58B970] w-3.5 h-3.5"
              />
              Household
            </label>
            <label className="flex items-center gap-1.5 text-xs font-bold text-ac-ink cursor-pointer">
              <input
                type="checkbox"
                checked={person.isDeceased}
                onChange={(e) => updatePerson({ isDeceased: e.target.checked })}
                className="accent-stone-600 w-3.5 h-3.5"
              />
              Deceased (✕)
            </label>
          </div>

          {person.isDeceased && (
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Year of Passing (optional)</label>
              <input
                value={person.deathYear || ''}
                onChange={(e) => updatePerson({ deathYear: e.target.value })}
                placeholder="e.g. 2021"
                className="w-full mt-0.5 px-2.5 py-1 text-xs rounded-lg border border-[#DCCBA9] bg-white"
              />
            </div>
          )}
        </div>

        {/* Animal Crossing 3D Character Customizer */}
        <div className="space-y-2.5 bg-[#F2FAF3] p-3 rounded-xl border border-[#CBE7D0]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#2F6F41]">
              <Sparkles className="w-3.5 h-3.5" />
              3D Clay Avatar
            </div>
            <span className="text-[10px] font-bold text-[#488C5B] bg-white px-2 py-0.5 rounded-full border border-[#CBE7D0]">
              {ANIMAL_SPECIES_META[person.species].label}
            </span>
          </div>

          {/* Live 3D Portrait Preview */}
          {(() => {
            const portraitUrl = renderCharacterPortrait3D(person, 0.24);
            return portraitUrl ? (
              <div className="flex items-center gap-3 bg-gradient-to-br from-[#FFFDF7] to-[#EAF8EC] p-2.5 rounded-xl border border-[#CBE7D0]">
                <img
                  src={portraitUrl}
                  alt={person.name}
                  className="w-16 h-16 rounded-2xl bg-[#E8F6FA] border-2 border-white shadow-ac-sm object-contain shrink-0"
                />
                <div className="text-[11px] leading-snug text-[#496F53]">
                  <div className="font-extrabold text-[#2B5838]">{person.name}’s 3D Avatar</div>
                  <p className="mt-0.5 text-[10px] text-[#5B7D64]">
                    Synced across the 3D village, genogram badges, and animated exports.
                  </p>
                </div>
              </div>
            ) : null;
          })()}

          <div className="grid grid-cols-5 gap-1.5">
            {(Object.keys(ANIMAL_SPECIES_META) as AnimalSpecies[]).map((sp) => {
              const meta = ANIMAL_SPECIES_META[sp];
              const active = person.species === sp;
              return (
                <button
                  key={sp}
                  onClick={() => {
                    soundEngine.playPop();
                    updatePerson({ species: sp, furColor: meta.defaultFur });
                  }}
                  className={`flex flex-col items-center py-1.5 rounded-xl border text-[10px] font-bold transition-all ${
                    active
                      ? 'bg-white border-[#48A96B] ring-2 ring-[#48A96B]/30 scale-105'
                      : 'bg-white/70 border-[#D8EBD9] hover:bg-white'
                  }`}
                >
                  <span className="text-base">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#496F53]">Outfit Color</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {SHIRT_PALETTE.map((col) => (
                <button
                  key={col}
                  onClick={() => updatePerson({ shirtColor: col })}
                  style={{ backgroundColor: col }}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    person.shirtColor === col ? 'border-[#3A2B20] scale-110' : 'border-white'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Live Interpersonal Relationships (great for Village What-If Simulation!) */}
        <div className="space-y-2 bg-[#FFF9F2] p-3 rounded-xl border border-[#ECDCC7]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-extrabold text-[#6E4F32]">
              <Heart className="w-3.5 h-3.5 text-ac-coral" />
              Emotional Ties ({myEmotionalLinks.length})
            </span>
          </div>

          {myEmotionalLinks.length === 0 ? (
            <p className="text-[11px] text-[#9A8875]">No emotional relationships linked yet.</p>
          ) : (
            <div className="space-y-1.5">
              {myEmotionalLinks.map((link) => {
                const otherId = link.sourceId === person.id ? link.targetId : link.sourceId;
                const other = caseData.people.find((p) => p.id === otherId);
                if (!other) return null;
                return (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#EAE0CF]"
                  >
                    <span className="text-xs font-bold text-ac-ink truncate">
                      {ANIMAL_SPECIES_META[other.species].emoji} {other.name}
                    </span>
                    <select
                      value={link.type}
                      onChange={(e) => {
                        const nextType = e.target.value as EmotionalRelationType;
                        onChangeCase((prev) => ({
                          ...prev,
                          emotionalLinks: prev.emotionalLinks.map((el) =>
                            el.id === link.id
                              ? { ...el, type: nextType, label: EMOTIONAL_RELATION_META[nextType].shortLabel }
                              : el
                          ),
                        }));
                      }}
                      className="text-[11px] font-bold rounded-md px-1.5 py-0.5 border border-[#DDD0B8] bg-[#FFFDF8]"
                    >
                      {Object.entries(EMOTIONAL_RELATION_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.shortLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() =>
                        onChangeCase((prev) => ({
                          ...prev,
                          emotionalLinks: prev.emotionalLinks.filter((el) => el.id !== link.id),
                        }))
                      }
                      className="text-stone-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick add relationship with another person right here */}
          {caseData.people.filter(
            (p) =>
              p.id !== person.id &&
              !myEmotionalLinks.some((l) => l.sourceId === p.id || l.targetId === p.id)
          ).length > 0 && (
            <div className="pt-1 flex items-center gap-1">
              <select
                id="quick-rel-target"
                className="flex-1 text-[11px] font-semibold rounded-lg px-2 py-1 border border-[#DDD0B8] bg-white"
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  quickAddEmotionalLink(e.target.value, 'close');
                  e.target.value = '';
                }}
              >
                <option value="">+ Add relationship with family member...</option>
                {caseData.people
                  .filter(
                    (p) =>
                      p.id !== person.id &&
                      !myEmotionalLinks.some((l) => l.sourceId === p.id || l.targetId === p.id)
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.role})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Custom Character Dialogues */}
        <div className="bg-[#FAF4E8] p-3 rounded-xl border border-[#E8DBC2]">
          <label className="text-[11px] font-bold text-[#7C6853]">
            💬 Character Dialogues (one per line · shown in Village & Genogram)
          </label>
          <textarea
            rows={3}
            value={(person.customDialogues || []).join('\n')}
            onChange={(e) =>
              updatePerson({
                customDialogues: e.target.value
                  .split('\n')
                  .map((s) => s.trim())
                  .filter((s) => s.length > 0),
              })
            }
            placeholder="e.g. Grandma, let me help with the dishes! ♥&#10;Art club at the welfare center was so fun!"
            className="w-full mt-1 px-2.5 py-2 text-xs rounded-xl border border-[#DCCBA9] bg-white resize-none"
          />
        </div>

        {/* Case Notes */}
        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Clinical Notes / Observations</label>
          <textarea
            rows={3}
            value={person.notes}
            onChange={(e) => updatePerson({ notes: e.target.value })}
            placeholder="Record health status, strengths, caregiving needs, and context..."
            className="w-full mt-1 px-2.5 py-2 text-xs rounded-xl border border-[#DCCBA9] bg-white resize-none"
          />
        </div>
      </div>
    );
  }

  // 2. Emotional Link Inspector
  if (selection?.kind === 'emotionalLink') {
    const link = caseData.emotionalLinks.find((l) => l.id === selection.id);
    if (!link) return null;
    const src = caseData.people.find((p) => p.id === link.sourceId);
    const tgt = caseData.people.find((p) => p.id === link.targetId);

    const updateLink = (patch: Partial<EmotionalLink>) => {
      onChangeCase((prev) => ({
        ...prev,
        emotionalLinks: prev.emotionalLinks.map((el) =>
          el.id === link.id ? { ...el, ...patch } : el
        ),
      }));
    };

    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-ac-ink">Edit Emotional Link</h3>
          <button
            onClick={() => {
              onChangeCase((prev) => ({
                ...prev,
                emotionalLinks: prev.emotionalLinks.filter((el) => el.id !== link.id),
              }));
              onSelect(null);
            }}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs font-bold bg-[#FAF4E8] p-3 rounded-xl border border-[#E6D7BD]">
          {src?.name} ↔ {tgt?.name}
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Relationship Type</label>
          <div className="grid grid-cols-1 gap-1.5 mt-1.5">
            {(Object.keys(EMOTIONAL_RELATION_META) as EmotionalRelationType[]).map((type) => {
              const meta = EMOTIONAL_RELATION_META[type];
              const active = link.type === type;
              return (
                <button
                  key={type}
                  onClick={() => updateLink({ type, label: meta.shortLabel })}
                  className={`text-left px-3 py-2 rounded-xl border text-xs transition-all ${
                    active
                      ? 'border-[#368F4D] bg-[#EAF9EE] font-extrabold'
                      : 'border-[#E6D7BD] bg-white hover:bg-[#FFF9EE]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span style={{ color: meta.color }}>{meta.label}</span>
                  </div>
                  <div className="text-[10px] text-[#8C7A66] font-normal mt-0.5">{meta.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Relationship Label</label>
          <input
            value={link.label || ''}
            onChange={(e) => updateLink({ label: e.target.value })}
            placeholder="e.g. Primary Caregiver, Financial Conflict"
            className="w-full mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
          />
        </div>
      </div>
    );
  }

  // 3. Family Structural Link Inspector
  if (selection?.kind === 'familyLink') {
    const link = caseData.familyLinks.find((l) => l.id === selection.id);
    if (!link) return null;

    const updateFamilyLink = (patch: Partial<FamilyLink>) => {
      onChangeCase((prev) => ({
        ...prev,
        familyLinks: prev.familyLinks.map((fl) => (fl.id === link.id ? { ...fl, ...patch } : fl)),
      }));
    };

    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-ac-ink">
            {link.type === 'partner' ? 'Partner / Union Line' : 'Parent–Child Link'}
          </h3>
          <button
            onClick={() => {
              onChangeCase((prev) => ({
                ...prev,
                familyLinks: prev.familyLinks.filter(
                  (fl) => fl.id !== link.id && fl.fromId !== link.id
                ),
              }));
              onSelect(null);
            }}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {link.type === 'partner' && (
          <>
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Union Status</label>
              <select
                value={link.partnerStatus || 'married'}
                onChange={(e) => updateFamilyLink({ partnerStatus: e.target.value as PartnerStatus })}
                className="w-full mt-1 px-2.5 py-2 text-xs font-bold rounded-lg border border-[#DCCBA9] bg-white"
              >
                {Object.entries(PARTNER_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label} ({v.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#7C6853]">Year Label (e.g. m.2010, d.2022)</label>
              <input
                value={link.yearLabel || ''}
                onChange={(e) => updateFamilyLink({ yearLabel: e.target.value })}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  // 4. EcoSystem Node Inspector
  if (selection?.kind === 'ecoSystem') {
    const sys = caseData.ecoSystems.find((s) => s.id === selection.id);
    if (!sys) return null;

    const updateSys = (patch: Partial<EcoSystemNode>) => {
      onChangeCase((prev) => ({
        ...prev,
        ecoSystems: prev.ecoSystems.map((s) => (s.id === sys.id ? { ...s, ...patch } : s)),
      }));
    };

    const myEcoLinks = caseData.ecoLinks.filter((l) => l.systemId === sys.id);

    return (
      <div className="p-4 space-y-4 overflow-y-auto h-full">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{ECO_CATEGORY_META[sys.category].emoji}</span>
            <div>
              <h3 className="text-sm font-extrabold text-ac-ink">External System</h3>
              <p className="text-[11px] text-[#8C7A66]">Displayed on Ecomap & as a Village Building</p>
            </div>
          </div>
          <button
            onClick={() => {
              onChangeCase((prev) => ({
                ...prev,
                ecoSystems: prev.ecoSystems.filter((s) => s.id !== sys.id),
                ecoLinks: prev.ecoLinks.filter((l) => l.systemId !== sys.id),
              }));
              onSelect(null);
            }}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 bg-[#FAF4E8] p-3 rounded-xl border border-[#E8DBC2]">
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">System / Agency Name</label>
            <input
              value={sys.name}
              onChange={(e) => updateSys({ name: e.target.value })}
              className="w-full mt-0.5 px-2.5 py-1.5 text-xs font-bold rounded-lg border border-[#DCCBA9] bg-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">Category</label>
            <select
              value={sys.category}
              onChange={(e) => updateSys({ category: e.target.value as EcoCategory })}
              className="w-full mt-0.5 px-2 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
            >
              {Object.entries(ECO_CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.emoji} {v.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">Contact / Point Person</label>
            <input
              value={sys.contact || ''}
              onChange={(e) => updateSys({ contact: e.target.value })}
              placeholder="e.g. Caseworker, Homeroom Teacher"
              className="w-full mt-0.5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DCCBA9] bg-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">Support Details / Notes</label>
            <textarea
              rows={3}
              value={sys.notes}
              onChange={(e) => updateSys({ notes: e.target.value })}
              className="w-full mt-0.5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DCCBA9] bg-white resize-none"
            />
          </div>
        </div>

        {/* Connected eco links */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-ac-ink">Linked Ties ({myEcoLinks.length})</span>
            <button
              onClick={() => {
                const newLink: EcoLink = {
                  id: `ecl-${Date.now()}`,
                  systemId: sys.id,
                  targetType: 'family',
                  relationType: 'strong',
                  energyFlow: 'to-family',
                  label: 'Resource Link',
                };
                onChangeCase((prev) => ({ ...prev, ecoLinks: [...prev.ecoLinks, newLink] }));
                onSelect({ kind: 'ecoLink', id: newLink.id });
              }}
              className="text-[11px] font-bold text-ac-leaf hover:underline flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Link to Family
            </button>
          </div>

          {myEcoLinks.map((l) => {
            const targetName =
              l.targetType === 'family'
                ? 'Whole Family'
                : caseData.people.find((p) => p.id === l.personId)?.name || 'Person';
            return (
              <div
                key={l.id}
                onClick={() => onSelect({ kind: 'ecoLink', id: l.id })}
                className="cursor-pointer bg-white p-2.5 rounded-xl border border-[#E5D7BD] hover:border-ac-leaf text-xs flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-ac-ink">
                    {targetName} · {ECO_RELATION_META[l.relationType].label.split('·')[0].trim()}
                  </div>
                  <div className="text-[10px] text-[#8C7A66]">
                    {ENERGY_FLOW_META[l.energyFlow].arrow} {l.label || ENERGY_FLOW_META[l.energyFlow].label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. EcoLink Inspector
  if (selection?.kind === 'ecoLink') {
    const link = caseData.ecoLinks.find((l) => l.id === selection.id);
    if (!link) return null;
    const sys = caseData.ecoSystems.find((s) => s.id === link.systemId);

    const updateEcoLink = (patch: Partial<EcoLink>) => {
      onChangeCase((prev) => ({
        ...prev,
        ecoLinks: prev.ecoLinks.map((el) => (el.id === link.id ? { ...el, ...patch } : el)),
      }));
    };

    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-ac-ink">Edit Ecomap Link</h3>
          <button
            onClick={() => {
              onChangeCase((prev) => ({
                ...prev,
                ecoLinks: prev.ecoLinks.filter((el) => el.id !== link.id),
              }));
              onSelect(null);
            }}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs font-bold bg-[#FAF4E8] p-3 rounded-xl border border-[#E6D7BD]">
          {sys?.name} ↔{' '}
          {link.targetType === 'family'
            ? 'Whole Family'
            : caseData.people.find((p) => p.id === link.personId)?.name}
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Connected Target</label>
          <select
            value={link.targetType === 'family' ? 'family' : link.personId || 'family'}
            onChange={(e) => {
              if (e.target.value === 'family') {
                updateEcoLink({ targetType: 'family', personId: undefined });
              } else {
                updateEcoLink({ targetType: 'person', personId: e.target.value });
              }
            }}
            className="w-full mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
          >
            <option value="family">🏡 Whole Family (Household)</option>
            {caseData.people.map((p) => (
              <option key={p.id} value={p.id}>
                {ANIMAL_SPECIES_META[p.species].emoji} {p.name} ({p.role})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Relationship Strength</label>
          <select
            value={link.relationType}
            onChange={(e) => updateEcoLink({ relationType: e.target.value as EcoRelationType })}
            className="w-full mt-1 px-2.5 py-1.5 text-xs font-bold rounded-lg border border-[#DCCBA9] bg-white"
          >
            {Object.entries(ECO_RELATION_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label} ({v.description})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Resource / Energy Flow</label>
          <select
            value={link.energyFlow}
            onChange={(e) => updateEcoLink({ energyFlow: e.target.value as EnergyFlow })}
            className="w-full mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
          >
            {Object.entries(ENERGY_FLOW_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.arrow} {v.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Link Label</label>
          <input
            value={link.label || ''}
            onChange={(e) => updateEcoLink({ label: e.target.value })}
            className="w-full mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#DCCBA9] bg-white"
          />
        </div>
      </div>
    );
  }

  // Default: Case Overview & Quick Roster
  return (
    <div className="p-4 space-y-4 overflow-y-auto h-full">
      <div>
        <h3 className="text-sm font-extrabold text-ac-ink">Case Overview</h3>
        <p className="text-[11px] text-[#8C7A66]">Click any person, line, or building to edit details.</p>
      </div>

      <div className="space-y-2 bg-[#FAF4E8] p-3 rounded-xl border border-[#E8DBC2]">
        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Case Title</label>
          <input
            value={caseData.title}
            onChange={(e) =>
              onChangeCase((prev) => ({
                ...prev,
                title: e.target.value,
                updatedAt: new Date().toISOString().slice(0, 10),
              }))
            }
            className="w-full mt-0.5 px-2.5 py-1.5 text-xs font-bold rounded-lg border border-[#DCCBA9] bg-white"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">Case Number</label>
            <input
              value={caseData.caseNumber}
              onChange={(e) => onChangeCase((prev) => ({ ...prev, caseNumber: e.target.value }))}
              className="w-full mt-0.5 px-2 py-1 text-xs rounded-lg border border-[#DCCBA9] bg-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#7C6853]">Caseworker</label>
            <input
              value={caseData.workerName}
              onChange={(e) => onChangeCase((prev) => ({ ...prev, workerName: e.target.value }))}
              className="w-full mt-0.5 px-2 py-1 text-xs rounded-lg border border-[#DCCBA9] bg-white"
            />
          </div>
        </div>
        <div>
          <label className="text-[11px] font-bold text-[#7C6853]">Case Summary / Key Needs</label>
          <textarea
            rows={4}
            value={caseData.summary}
            onChange={(e) => onChangeCase((prev) => ({ ...prev, summary: e.target.value }))}
            className="w-full mt-0.5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DCCBA9] bg-white resize-none"
          />
        </div>
      </div>

      {/* Quick Click Roster of Family Members */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-ac-ink mb-2">
          <User className="w-3.5 h-3.5 text-ac-leaf" />
          Family Members ({caseData.people.length})
        </div>
        <div className="space-y-1.5">
          {caseData.people.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect({ kind: 'person', id: p.id })}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-[#EAE0CF] hover:border-ac-leaf text-left transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="text-base">{ANIMAL_SPECIES_META[p.species].emoji}</span>
                <div>
                  <div className="text-xs font-bold text-ac-ink">
                    {p.name} {p.age !== undefined ? `(${p.age})` : ''}
                  </div>
                  <div className="text-[10px] text-[#8C7A66]">{p.role}</div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {p.isClient && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FFF2CC] text-[#B45309] text-[10px] font-extrabold">
                    CT
                  </span>
                )}
                {p.livesInHousehold && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E9FBF0] text-[#286B3E] text-[10px] font-bold">
                    Home
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Click List of EcoSystems */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-ac-ink mb-2">
          <Building2 className="w-3.5 h-3.5 text-amber-600" />
          External Systems ({caseData.ecoSystems.length})
        </div>
        <div className="space-y-1.5">
          {caseData.ecoSystems.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelect({ kind: 'ecoSystem', id: s.id })}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-[#EAE0CF] hover:border-amber-500 text-left transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="text-base">{ECO_CATEGORY_META[s.category].emoji}</span>
                <div>
                  <div className="text-xs font-bold text-ac-ink">{s.name}</div>
                  <div className="text-[10px] text-[#8C7A66]">{ECO_CATEGORY_META[s.category].label}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
