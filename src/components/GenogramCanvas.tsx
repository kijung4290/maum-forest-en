import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CaseRecord,
  EmotionalLink,
  EmotionalRelationType,
  FamilyLink,
  Gender,
  PartnerStatus,
  Person,
} from '../types/case';
import {
  ANIMAL_SPECIES_META,
  EMOTIONAL_RELATION_META,
  PARTNER_STATUS_META,
  SHIRT_PALETTE,
} from '../utils/constants';
import { buildCurvedPath, buildHouseholdOutline, buildZigzagPath } from '../utils/svgPaths';
import { soundEngine } from '../utils/sound';
import { renderCharacterPortrait3D } from '../village/portraitRenderer';
import { getPairDialogue, getPersonalGreeting } from '../village/dialogues';
import {
  HeartHandshake,
  Link2,
  MessageCircle,
  MousePointer2,
  Play,
  Pause,
  Plus,
  Sparkles,
  Users,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
} from 'lucide-react';

export type GenogramSelection =
  | { kind: 'person'; id: string }
  | { kind: 'familyLink'; id: string }
  | { kind: 'emotionalLink'; id: string }
  | null;

type EditorTool = 'select' | 'partner' | 'parent-child' | 'emotional';

interface GenogramCanvasProps {
  caseData: CaseRecord;
  selection: GenogramSelection;
  onSelect: (sel: GenogramSelection) => void;
  onChangeCase: (updater: (prev: CaseRecord) => CaseRecord) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
  readOnly?: boolean;
}

const NODE_RADIUS = 26;

export const GenogramCanvas: React.FC<GenogramCanvasProps> = ({
  caseData,
  selection,
  onSelect,
  onChangeCase,
  svgRef,
  readOnly = false,
}) => {
  const [tool, setTool] = useState<EditorTool>('select');
  const [newPartnerStatus, setNewPartnerStatus] = useState<PartnerStatus>('married');
  const [newEmotionalType, setNewEmotionalType] = useState<EmotionalRelationType>('close');
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showAnimalBadges, setShowAnimalBadges] = useState(true);
  const [showEmotionalLines, setShowEmotionalLines] = useState(true);
  const [animateMotion, setAnimateMotion] = useState(true);
  const [showDialogues, setShowDialogues] = useState(true);
  const [dialogueTick, setDialogueTick] = useState(0);

  // Cycle relationship conversation spotlight every 3.6 seconds when motion & dialogues are ON
  useEffect(() => {
    if (!animateMotion || !showDialogues) return;
    const id = window.setInterval(() => {
      setDialogueTick((t) => t + 1);
    }, 3600);
    return () => window.clearInterval(id);
  }, [animateMotion, showDialogues]);

  const portraits3D = useMemo(() => {
    const map = new Map<string, string>();
    if (!showAnimalBadges) return map;
    caseData.people.forEach((p) => {
      const url = renderCharacterPortrait3D(p, 0.22);
      if (url) map.set(p.id, url);
    });
    return map;
  }, [caseData.people, showAnimalBadges]);

  const draggingNodeRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);

  const peopleMap = useMemo(() => {
    const map = new Map<string, Person>();
    caseData.people.forEach((p) => map.set(p.id, p));
    return map;
  }, [caseData.people]);

  // Active relationship conversation bubbles for intuitive relationship storytelling on the Genogram
  const activeBubbles = useMemo(() => {
    if (!showDialogues) return [] as Array<{ personId: string; x: number; y: number; text: string; color: string }>;
    const links = caseData.emotionalLinks;
    let chosenLink: EmotionalLink | undefined;

    if (selection?.kind === 'emotionalLink') {
      chosenLink = links.find((l) => l.id === selection.id);
    } else if (selection?.kind === 'person') {
      const personLinks = links.filter(
        (l) => l.sourceId === selection.id || l.targetId === selection.id
      );
      if (personLinks.length > 0) {
        chosenLink = personLinks[dialogueTick % personLinks.length];
      } else {
        const p = peopleMap.get(selection.id);
        if (p) {
          return [
            {
              personId: p.id,
              x: p.x,
              y: p.y - 54,
              text: getPersonalGreeting(p, caseData),
              color: '#58B970',
            },
          ];
        }
      }
    } else if (links.length > 0) {
      chosenLink = links[dialogueTick % links.length];
    }

    if (!chosenLink) return [];
    const src = peopleMap.get(chosenLink.sourceId);
    const tgt = peopleMap.get(chosenLink.targetId);
    if (!src || !tgt) return [];

    const ex = getPairDialogue(src, tgt, chosenLink);
    const meta = EMOTIONAL_RELATION_META[chosenLink.type];
    // Offset vertically slightly if the two nodes are at nearly the same Y so bubbles never collide
    const sameRow = Math.abs(src.y - tgt.y) < 35;
    return [
      {
        personId: src.id,
        x: src.x,
        y: src.y - (sameRow ? 62 : 52),
        text: ex.speakerLine,
        color: meta.color,
      },
      {
        personId: tgt.id,
        x: tgt.x,
        y: tgt.y - (sameRow ? 46 : 52),
        text: ex.listenerLine,
        color: meta.color,
      },
    ];
  }, [showDialogues, caseData, selection, dialogueTick, peopleMap]);

  const partnerLinks = useMemo(
    () => caseData.familyLinks.filter((l) => l.type === 'partner'),
    [caseData.familyLinks]
  );

  const partnerLinkMap = useMemo(() => {
    const map = new Map<string, FamilyLink>();
    partnerLinks.forEach((l) => map.set(l.id, l));
    return map;
  }, [partnerLinks]);

  const parentChildLinks = useMemo(
    () => caseData.familyLinks.filter((l) => l.type === 'parent-child'),
    [caseData.familyLinks]
  );

  const householdPath = useMemo(() => {
    const members = caseData.people.filter((p) => p.livesInHousehold);
    return buildHouseholdOutline(
      members.map((m) => ({ x: m.x, y: m.y })),
      56
    );
  }, [caseData.people]);

  const getPartnerMidpoint = (link: FamilyLink): { x: number; y: number } | null => {
    const a = peopleMap.get(link.fromId);
    const b = peopleMap.get(link.toId);
    if (!a || !b) return null;
    const dropY = Math.max(a.y, b.y) + NODE_RADIUS + 20;
    return { x: (a.x + b.x) / 2, y: dropY };
  };

  const clientToSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 400, y: 260 };
    const rect = svg.getBoundingClientRect();
    const vbWidth = 960;
    const vbHeight = 620;
    const sx = ((clientX - rect.left) / rect.width) * vbWidth;
    const sy = ((clientY - rect.top) / rect.height) * vbHeight;
    return {
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    };
  };

  const handleAddPerson = (gender: Gender) => {
    soundEngine.playPop();
    const speciesKeys = Object.keys(ANIMAL_SPECIES_META) as (keyof typeof ANIMAL_SPECIES_META)[];
    const species = speciesKeys[caseData.people.length % speciesKeys.length];
    const meta = ANIMAL_SPECIES_META[species];
    const newPerson: Person = {
      id: `p-${Date.now()}`,
      name: gender === 'male' ? 'New Member (M)' : gender === 'female' ? 'New Member (F)' : 'New Member',
      role: 'Family Member',
      gender,
      age: 35,
      isClient: caseData.people.length === 0,
      isDeceased: false,
      livesInHousehold: true,
      species,
      furColor: meta.defaultFur,
      shirtColor: SHIRT_PALETTE[caseData.people.length % SHIRT_PALETTE.length],
      traits: [],
      notes: '',
      x: 240 + (caseData.people.length % 4) * 145,
      y: 150 + Math.floor(caseData.people.length / 4) * 145,
    };
    onChangeCase((prev) => ({
      ...prev,
      people: [...prev.people, newPerson],
    }));
    onSelect({ kind: 'person', id: newPerson.id });
    setTool('select');
  };

  const handleNodeMouseDown = (e: React.MouseEvent, person: Person) => {
    e.stopPropagation();

    if (tool === 'partner') {
      if (!pendingSourceId) {
        setPendingSourceId(person.id);
        soundEngine.playPop();
      } else if (pendingSourceId !== person.id) {
        const exists = caseData.familyLinks.some(
          (l) =>
            l.type === 'partner' &&
            ((l.fromId === pendingSourceId && l.toId === person.id) ||
              (l.fromId === person.id && l.toId === pendingSourceId))
        );
        if (!exists) {
          const newLink: FamilyLink = {
            id: `fl-${Date.now()}`,
            type: 'partner',
            fromId: pendingSourceId,
            toId: person.id,
            partnerStatus: newPartnerStatus,
          };
          onChangeCase((prev) => ({
            ...prev,
            familyLinks: [...prev.familyLinks, newLink],
          }));
          onSelect({ kind: 'familyLink', id: newLink.id });
          soundEngine.playHeart();
        }
        setPendingSourceId(null);
      }
      return;
    }

    if (tool === 'parent-child') {
      if (!pendingSourceId) {
        // Check if this person is part of a partner link; if so, user can also click the partner line directly,
        // or we pick their person id as single-parent source.
        setPendingSourceId(person.id);
        soundEngine.playPop();
      } else if (pendingSourceId !== person.id) {
        const newLink: FamilyLink = {
          id: `fl-${Date.now()}`,
          type: 'parent-child',
          fromId: pendingSourceId,
          toId: person.id,
        };
        onChangeCase((prev) => ({
          ...prev,
          familyLinks: [...prev.familyLinks, newLink],
        }));
        onSelect({ kind: 'familyLink', id: newLink.id });
        soundEngine.playPop();
        setPendingSourceId(null);
      }
      return;
    }

    if (tool === 'emotional') {
      if (!pendingSourceId) {
        setPendingSourceId(person.id);
        soundEngine.playPop();
      } else if (pendingSourceId !== person.id) {
        const newLink: EmotionalLink = {
          id: `el-${Date.now()}`,
          sourceId: pendingSourceId,
          targetId: person.id,
          type: newEmotionalType,
          label: EMOTIONAL_RELATION_META[newEmotionalType].shortLabel,
        };
        onChangeCase((prev) => ({
          ...prev,
          emotionalLinks: [...prev.emotionalLinks, newLink],
        }));
        onSelect({ kind: 'emotionalLink', id: newLink.id });
        if (newEmotionalType === 'conflict') soundEngine.playConflict();
        else soundEngine.playHeart();
        setPendingSourceId(null);
      }
      return;
    }

    // Select & drag (disable dragging in readOnly viewer mode)
    onSelect({ kind: 'person', id: person.id });
    if (readOnly) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    draggingNodeRef.current = {
      id: person.id,
      startX: pt.x,
      startY: pt.y,
      origX: person.x,
      origY: person.y,
    };
  };

  const handlePartnerLineClick = (e: React.MouseEvent, link: FamilyLink) => {
    e.stopPropagation();
    if (tool === 'parent-child' && !pendingSourceId) {
      setPendingSourceId(link.id);
      soundEngine.playPop();
      return;
    }
    onSelect({ kind: 'familyLink', id: link.id });
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool !== 'select') {
      setPendingSourceId(null);
      return;
    }
    onSelect(null);
    panningRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (draggingNodeRef.current) {
      const drag = draggingNodeRef.current;
      const pt = clientToSvgPoint(e.clientX, e.clientY);
      const nextX = Math.round((drag.origX + (pt.x - drag.startX)) / 8) * 8;
      const nextY = Math.round((drag.origY + (pt.y - drag.startY)) / 8) * 8;
      onChangeCase((prev) => ({
        ...prev,
        people: prev.people.map((p) =>
          p.id === drag.id
            ? { ...p, x: Math.max(50, Math.min(910, nextX)), y: Math.max(50, Math.min(570, nextY)) }
            : p
        ),
      }));
      return;
    }

    if (panningRef.current) {
      const p = panningRef.current;
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      setPan({ x: p.origPanX + dx * 0.75, y: p.origPanY + dy * 0.75 });
    }
  };

  const handleSvgMouseUp = () => {
    draggingNodeRef.current = null;
    panningRef.current = null;
  };

  const handleAutoLayout = () => {
    soundEngine.playPop();
    onChangeCase((prev) => {
      // Group roughly by age into 3 generations: senior (>=60), adult (25-59), youth (<25)
      const gen1 = prev.people.filter((p) => (p.age ?? 40) >= 60);
      const gen2 = prev.people.filter((p) => (p.age ?? 40) >= 24 && (p.age ?? 40) < 60);
      const gen3 = prev.people.filter((p) => (p.age ?? 40) < 24);
      const rows = [gen1, gen2, gen3].filter((r) => r.length > 0);
      const updated = new Map<string, { x: number; y: number }>();

      rows.forEach((row, rIdx) => {
        const y = rows.length === 1 ? 290 : 120 + rIdx * 155;
        const gap = Math.min(185, 720 / Math.max(1, row.length));
        const startX = 480 - ((row.length - 1) * gap) / 2;
        row.forEach((p, cIdx) => {
          updated.set(p.id, { x: Math.round(startX + cIdx * gap), y });
        });
      });

      return {
        ...prev,
        people: prev.people.map((p) => {
          const pos = updated.get(p.id);
          return pos ? { ...p, x: pos.x, y: pos.y } : p;
        }),
      };
    });
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="relative flex flex-col w-full h-full overflow-hidden rounded-2xl border-2 border-[#E4D5BA] bg-[#FFFDF8] shadow-ac">
      {/* Floating Top Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAF2E1] border-b border-[#E7D9BE]">
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              setTool('select');
              setPendingSourceId(null);
            }}
            className={`ac-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
              tool === 'select'
                ? 'bg-ac-leaf text-white shadow-ac-sm'
                : 'bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FFF8EA]'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Select/Move
          </button>

          <div className="h-5 w-px bg-[#DFD0B4] mx-0.5" />

          <button
            onClick={() => handleAddPerson('male')}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#EFF7FC]"
            title="Add Male Member (□)"
          >
            <Plus className="w-3.5 h-3.5 text-sky-600" />
            <span>□ Male</span>
          </button>
          <button
            onClick={() => handleAddPerson('female')}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FEF2F2]"
            title="Add Female Member (○)"
          >
            <Plus className="w-3.5 h-3.5 text-rose-500" />
            <span>○ Female</span>
          </button>

          <div className="h-5 w-px bg-[#DFD0B4] mx-0.5" />

          {/* Partner link tool */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setTool('partner');
                setPendingSourceId(null);
              }}
              className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold ${
                tool === 'partner'
                  ? 'bg-[#6A994E] text-white shadow-ac-sm'
                  : 'bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FFF8EA]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Partner
            </button>
            {tool === 'partner' && (
              <select
                value={newPartnerStatus}
                onChange={(e) => setNewPartnerStatus(e.target.value as PartnerStatus)}
                className="text-xs font-semibold rounded-full px-2 py-1 border border-[#D8C7A8] bg-white text-ac-ink"
              >
                {Object.entries(PARTNER_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label} ({v.symbol})
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={() => {
              setTool('parent-child');
              setPendingSourceId(null);
            }}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold ${
              tool === 'parent-child'
                ? 'bg-[#5A8CC8] text-white shadow-ac-sm'
                : 'bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FFF8EA]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Parent–Child
          </button>

          {/* Emotional link tool */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setTool('emotional');
                setPendingSourceId(null);
              }}
              className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold ${
                tool === 'emotional'
                  ? 'bg-ac-coral text-white shadow-ac-sm'
                  : 'bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FFF8EA]'
              }`}
            >
              <HeartHandshake className="w-3.5 h-3.5" />
              Emotional Line
            </button>
            {tool === 'emotional' && (
              <select
                value={newEmotionalType}
                onChange={(e) => setNewEmotionalType(e.target.value as EmotionalRelationType)}
                className="text-xs font-semibold rounded-full px-2 py-1 border border-[#D8C7A8] bg-white text-ac-ink"
              >
                {Object.entries(EMOTIONAL_RELATION_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        ) : (
          <div className="text-xs font-extrabold text-[#5C4936] px-1">
            📐 Interactive Standard Genogram · Click any person to explore dialogues & ties
          </div>
        )}

        {/* Right utility buttons */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowEmotionalLines((v) => !v)}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA]"
            title="Toggle emotional relationship lines"
          >
            {showEmotionalLines ? <Eye className="w-3.5 h-3.5 text-ac-leaf" /> : <EyeOff className="w-3.5 h-3.5 text-stone-400" />}
            Ties
          </button>
          <button
            onClick={() => setShowDialogues((v) => !v)}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border ${
              showDialogues
                ? 'bg-[#E9FBF0] border-[#9AD8B1] text-[#286B3E]'
                : 'bg-white border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA]'
            }`}
            title="Toggle two-way relationship dialogue bubbles"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Dialogues
          </button>
          <button
            onClick={() => setAnimateMotion((v) => !v)}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border ${
              animateMotion
                ? 'bg-[#E9FBF0] border-[#9AD8B1] text-[#286B3E]'
                : 'bg-white border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA]'
            }`}
            title="Toggle live motion preview on the genogram"
          >
            {animateMotion ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {animateMotion ? 'Motion ON' : 'Paused'}
          </button>
          <button
            onClick={() => setShowAnimalBadges((v) => !v)}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA]"
            title="Toggle 3D character portrait badges (turn off for formal reports)"
          >
            <span>🐾</span>
            {showAnimalBadges ? '3D Badges' : 'Symbols Only'}
          </button>
          <button
            onClick={handleAutoLayout}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA] ${readOnly ? 'hidden' : ''}`}
            title="Auto-arrange by generation"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Layout
          </button>
          <div className="flex items-center bg-white border border-[#E2D3B8] rounded-full px-1">
            <button onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))} className="p-1 hover:text-ac-leaf">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-bold w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))} className="p-1 hover:text-ac-leaf">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1 hover:text-ac-leaf"
              title="Reset view"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Tool status banner */}
      {tool !== 'select' && (
        <div className="no-print bg-[#FFF4D6] border-b border-[#ECD8A2] px-4 py-1.5 text-xs font-semibold text-[#7A5414] flex items-center justify-between">
          <span>
            {tool === 'partner' &&
              (pendingSourceId
                ? '👉 Click the second partner/spouse to complete the link.'
                : '👉 Click the first partner/spouse to start a marriage or cohabitation link.')}
            {tool === 'parent-child' &&
              (pendingSourceId
                ? '👉 Click the child node to connect.'
                : '👉 Click the parents’ partner line (or a single parent) first.')}
            {tool === 'emotional' &&
              (pendingSourceId
                ? `👉 Click the other family member to connect (${EMOTIONAL_RELATION_META[newEmotionalType].shortLabel}).`
                : '👉 Click the first person to start an emotional relationship line.')}
          </span>
          <button
            onClick={() => {
              setTool('select');
              setPendingSourceId(null);
            }}
            className="underline text-[#8C5A10] hover:text-black"
          >
            Done / Cancel
          </button>
        </div>
      )}

      {/* Main SVG Workspace */}
      <div className="relative flex-1 grid-paper overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 960 620"
          className={`w-full h-full select-none ${animateMotion ? 'geno-animate' : ''}`}
          onMouseDown={handleSvgMouseDown}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={handleSvgMouseUp}
        >
          <defs>
            <clipPath id="geno-portrait-clip">
              <circle cx="0" cy="0" r="15" />
            </clipPath>
          </defs>
          {/* Report header inside SVG so PNG exports include case metadata */}
          <g>
            <text x="24" y="30" fontSize="15" fontWeight="800" fill="#4A3B2C">
              Genogram · {caseData.title}
            </text>
            <text x="24" y="48" fontSize="11" fill="#8C7A66">
              Case #: {caseData.caseNumber} | Worker: {caseData.workerName} | Updated: {caseData.updatedAt}
            </text>
          </g>

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* 1. Co-habiting household dotted enclosure */}
            {householdPath && (
              <g>
                <path
                  d={householdPath}
                  className="geno-household-dash"
                  fill="rgba(184, 232, 196, 0.16)"
                  stroke="#58A86C"
                  strokeWidth="2.2"
                  strokeDasharray="8 6"
                />
                {(() => {
                  const members = caseData.people.filter((p) => p.livesInHousehold);
                  const minX = Math.min(...members.map((m) => m.x)) - 44;
                  const minY = Math.min(...members.map((m) => m.y)) - 64;
                  return (
                    <g transform={`translate(${minX}, ${minY})`}>
                      <rect x="0" y="0" width="84" height="22" rx="11" fill="#58A86C" />
                      <text x="42" y="15" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#FFFFFF">
                        Household
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* 2. Structural Partner Links */}
            {partnerLinks.map((link) => {
              const a = peopleMap.get(link.fromId);
              const b = peopleMap.get(link.toId);
              if (!a || !b) return null;
              const dropY = Math.max(a.y, b.y) + NODE_RADIUS + 20;
              const midX = (a.x + b.x) / 2;
              const isSelected = selection?.kind === 'familyLink' && selection.id === link.id;
              const isPendingParent = pendingSourceId === link.id;
              const status = link.partnerStatus || 'married';

              return (
                <g
                  key={link.id}
                  className="cursor-pointer"
                  onClick={(e) => handlePartnerLineClick(e, link)}
                >
                  {/* Wider invisible hit area */}
                  <path
                    d={`M ${a.x} ${a.y + NODE_RADIUS} V ${dropY} H ${b.x} V ${b.y + NODE_RADIUS}`}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="14"
                  />
                  <path
                    d={`M ${a.x} ${a.y + NODE_RADIUS} V ${dropY} H ${b.x} V ${b.y + NODE_RADIUS}`}
                    fill="none"
                    stroke={isSelected || isPendingParent ? '#E07A2F' : '#4A3B2C'}
                    strokeWidth={isSelected || isPendingParent ? 3.5 : 2.2}
                    strokeDasharray={status === 'cohabiting' ? '6 5' : undefined}
                  />
                  {/* Separated / Divorced slash markers */}
                  {(status === 'separated' || status === 'divorced') && (
                    <g stroke={isSelected ? '#E07A2F' : '#D44D44'} strokeWidth="2.4" strokeLinecap="round">
                      <line x1={midX - 6} y1={dropY + 9} x2={midX + 4} y2={dropY - 9} />
                      {status === 'divorced' && (
                        <line x1={midX + 2} y1={dropY + 9} x2={midX + 12} y2={dropY - 9} />
                      )}
                    </g>
                  )}
                  {link.yearLabel && (
                    <text
                      x={midX}
                      y={dropY - 12}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#7D6B59"
                    >
                      {link.yearLabel}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 3. Structural Parent-Child Links */}
            {parentChildLinks.map((link) => {
              const child = peopleMap.get(link.toId);
              if (!child) return null;

              let origin: { x: number; y: number } | null = null;
              const parentPartnerLink = partnerLinkMap.get(link.fromId);
              if (parentPartnerLink) {
                origin = getPartnerMidpoint(parentPartnerLink);
              } else {
                const singleParent = peopleMap.get(link.fromId);
                if (singleParent) {
                  origin = { x: singleParent.x, y: singleParent.y + NODE_RADIUS };
                }
              }
              if (!origin) return null;

              const childTopY = child.y - NODE_RADIUS;
              const midY = (origin.y + childTopY) / 2;
              const isSelected = selection?.kind === 'familyLink' && selection.id === link.id;
              const pathD = `M ${origin.x} ${origin.y} V ${midY} H ${child.x} V ${childTopY}`;

              return (
                <g
                  key={link.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'familyLink', id: link.id });
                  }}
                >
                  <path d={pathD} fill="none" stroke="transparent" strokeWidth="12" />
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isSelected ? '#E07A2F' : '#574738'}
                    strokeWidth={isSelected ? 3.2 : 2}
                  />
                </g>
              );
            })}

            {/* 4. Emotional / Interactional Relationship Lines */}
            {showEmotionalLines &&
              caseData.emotionalLinks.map((link, idx) => {
                const src = peopleMap.get(link.sourceId);
                const tgt = peopleMap.get(link.targetId);
                if (!src || !tgt) return null;

                const meta = EMOTIONAL_RELATION_META[link.type];
                const isSelected = selection?.kind === 'emotionalLink' && selection.id === link.id;
                const curveOffset = (idx % 2 === 0 ? 1 : -1) * 34;
                const base = buildCurvedPath(src, tgt, curveOffset, 0);

                return (
                  <g
                    key={link.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect({ kind: 'emotionalLink', id: link.id });
                    }}
                  >
                    {/* Invisible hit path */}
                    <path d={base.d} fill="none" stroke="transparent" strokeWidth="16" />

                    {link.type === 'conflict' && (
                      <path
                        d={buildZigzagPath(src, tgt, 6, 13, curveOffset)}
                        className="geno-conflict-line"
                        fill="none"
                        stroke={isSelected ? '#B91C1C' : meta.color}
                        strokeWidth={isSelected ? 3.2 : 2.3}
                        strokeLinejoin="round"
                      />
                    )}

                    {link.type === 'very-close' && (
                      <>
                        {[-4.5, 0, 4.5].map((off) => (
                          <path
                            key={off}
                            d={buildCurvedPath(src, tgt, curveOffset, off).d}
                            fill="none"
                            stroke={meta.color}
                            strokeWidth={isSelected ? 2.6 : 1.9}
                          />
                        ))}
                        {animateMotion && (
                          <circle r="4" fill="#34D378" stroke="#FFFFFF" strokeWidth="1.2">
                            <animateMotion dur="2.4s" repeatCount="indefinite" path={base.d} />
                          </circle>
                        )}
                      </>
                    )}

                    {link.type === 'close' && (
                      <>
                        {[-3, 3].map((off) => (
                          <path
                            key={off}
                            d={buildCurvedPath(src, tgt, curveOffset, off).d}
                            fill="none"
                            stroke={meta.color}
                            strokeWidth={isSelected ? 2.6 : 2}
                          />
                        ))}
                        {animateMotion && (
                          <circle r="3.4" fill="#58C97E" stroke="#FFFFFF" strokeWidth="1">
                            <animateMotion dur="3.1s" repeatCount="indefinite" path={base.d} />
                          </circle>
                        )}
                      </>
                    )}

                    {link.type === 'normal' && (
                      <path
                        d={base.d}
                        fill="none"
                        stroke={meta.color}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                    )}

                    {link.type === 'distant' && (
                      <path
                        d={base.d}
                        className="geno-distant-dash"
                        fill="none"
                        stroke={meta.color}
                        strokeWidth={isSelected ? 3 : 2}
                        strokeDasharray="6 6"
                      />
                    )}

                    {link.type === 'cutoff' && (
                      <>
                        <path
                          d={base.d}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth={isSelected ? 3 : 2.2}
                        />
                        {/* Center break symbol */}
                        <g transform={`translate(${base.mid.x}, ${base.mid.y}) rotate(${(base.angle * 180) / Math.PI})`}>
                          <rect x="-7" y="-9" width="14" height="18" fill="#FFFDF8" />
                          <line x1="-6" y1="-9" x2="-6" y2="9" stroke={meta.color} strokeWidth="2.5" />
                          <line x1="6" y1="-9" x2="6" y2="9" stroke={meta.color} strokeWidth="2.5" />
                        </g>
                      </>
                    )}

                    {/* Relationship label pill */}
                    {link.label && (
                      <g transform={`translate(${base.mid.x}, ${base.mid.y - 12})`}>
                        <rect
                          x={-Math.max(30, (link.label.length * 5.8 + 18) / 2)}
                          y="-9"
                          width={Math.max(60, link.label.length * 5.8 + 18)}
                          height="18"
                          rx="9"
                          fill={isSelected ? '#FEF3C7' : '#FFFFFF'}
                          stroke={meta.color}
                          strokeWidth="1.2"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill={meta.color}
                        >
                          {link.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

            {/* 5. Person Nodes */}
            {caseData.people.map((person) => {
              const isSelected = selection?.kind === 'person' && selection.id === person.id;
              const isPending = pendingSourceId === person.id;
              const speciesMeta = ANIMAL_SPECIES_META[person.species];
              const strokeColor = isPending
                ? '#F59E0B'
                : isSelected
                  ? '#368F4D'
                  : person.isClient
                    ? '#D96B27'
                    : '#4A3B2C';

              return (
                <g
                  key={person.id}
                  transform={`translate(${person.x}, ${person.y})`}
                  className="cursor-grab active:cursor-grabbing"
                  onMouseDown={(e) => handleNodeMouseDown(e, person)}
                >
                  {/* Gentle CT pulsing halo */}
                  {person.isClient && (
                    <circle
                      r={NODE_RADIUS + 8}
                      className="geno-ct-halo"
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2"
                      opacity="0.45"
                    />
                  )}

                  {/* Selection Halo */}
                  {(isSelected || isPending) && (
                    <circle
                      r={NODE_RADIUS + 10}
                      fill={isPending ? 'rgba(245, 158, 11, 0.16)' : 'rgba(88, 185, 112, 0.18)'}
                      stroke={strokeColor}
                      strokeWidth="1.8"
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Standard Genogram Geometric Symbol */}
                  {person.gender === 'male' && (
                    <>
                      <rect
                        x={-NODE_RADIUS}
                        y={-NODE_RADIUS}
                        width={NODE_RADIUS * 2}
                        height={NODE_RADIUS * 2}
                        rx="4"
                        fill={person.isDeceased ? '#F3EFE8' : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth={person.isClient ? 2.8 : 2.3}
                      />
                      {person.isClient && (
                        <rect
                          x={-NODE_RADIUS + 5}
                          y={-NODE_RADIUS + 5}
                          width={(NODE_RADIUS - 5) * 2}
                          height={(NODE_RADIUS - 5) * 2}
                          rx="2"
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="1.7"
                        />
                      )}
                    </>
                  )}

                  {person.gender === 'female' && (
                    <>
                      <circle
                        r={NODE_RADIUS}
                        fill={person.isDeceased ? '#F3EFE8' : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth={person.isClient ? 2.8 : 2.3}
                      />
                      {person.isClient && (
                        <circle
                          r={NODE_RADIUS - 5}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="1.7"
                        />
                      )}
                    </>
                  )}

                  {person.gender === 'other' && (
                    <>
                      <polygon
                        points={`0,${-NODE_RADIUS - 2} ${NODE_RADIUS + 2},0 0,${NODE_RADIUS + 2} ${-NODE_RADIUS - 2},0`}
                        fill={person.isDeceased ? '#F3EFE8' : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth={person.isClient ? 2.8 : 2.3}
                      />
                      {person.isClient && (
                        <polygon
                          points={`0,${-NODE_RADIUS + 4} ${NODE_RADIUS - 4},0 0,${NODE_RADIUS - 4} ${-NODE_RADIUS + 4},0`}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="1.5"
                        />
                      )}
                    </>
                  )}

                  {/* Deceased X mark */}
                  {person.isDeceased && (
                    <g stroke="#7A6E65" strokeWidth="2.2" opacity="0.8">
                      <line x1={-17} y1={-17} x2={17} y2={17} />
                      <line x1={17} y1={-17} x2={-17} y2={17} />
                    </g>
                  )}

                  {/* Age inside symbol */}
                  {person.age !== undefined && (
                    <text
                      x="0"
                      y="5"
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="800"
                      fill={person.isDeceased ? '#7A6E65' : '#3E3024'}
                    >
                      {person.age}
                    </text>
                  )}

                  {/* CT badge */}
                  {person.isClient && (
                    <g transform="translate(-32, -32)">
                      <rect x="0" y="0" width="26" height="16" rx="8" fill="#E07A2F" />
                      <text x="13" y="11.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFF">
                        CT
                      </text>
                    </g>
                  )}

                  {/* Optional cute 3D Animal Crossing character portrait medallion */}
                  {showAnimalBadges && (
                    <g transform="translate(24, -22)">
                      <g
                        className="geno-portrait-bob"
                        style={{ animationDelay: `${(person.x % 7) * 0.22}s` }}
                      >
                        <circle
                          r="16.5"
                          fill="#FFFDF7"
                          stroke={person.isClient ? '#E07A2F' : '#58B970'}
                          strokeWidth="2.2"
                        />
                        {portraits3D.get(person.id) ? (
                          <image
                            href={portraits3D.get(person.id)}
                            x="-16"
                            y="-16"
                            width="32"
                            height="32"
                            clipPath="url(#geno-portrait-clip)"
                          />
                        ) : (
                          <>
                            <circle r="13" fill={person.furColor} />
                            <text x="0" y="4.5" textAnchor="middle" fontSize="13">
                              {speciesMeta.emoji}
                            </text>
                          </>
                        )}
                      </g>
                    </g>
                  )}

                  {/* Name & Role caption */}
                  <text
                    x="0"
                    y={NODE_RADIUS + 16}
                    textAnchor="middle"
                    fontSize="12.5"
                    fontWeight="800"
                    fill="#3E3024"
                  >
                    {person.name}
                  </text>
                  <text
                    x="0"
                    y={NODE_RADIUS + 30}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#7D6B59"
                  >
                    {person.role}
                    {person.isDeceased && person.deathYear ? ` (d. ${person.deathYear})` : ''}
                  </text>
                </g>
              );
            })}

            {/* 6. Live Relationship Speech Bubbles (intuitive storytelling on the Genogram) */}
            {activeBubbles.map((b) => {
              const display = b.text.length > 44 ? `${b.text.slice(0, 43)}…` : b.text;
              const bw = Math.min(285, Math.max(120, display.length * 5.7 + 24));
              const clampedX = Math.max(bw / 2 + 16, Math.min(960 - bw / 2 - 16, b.x));
              const clampedY = Math.max(66, b.y);
              return (
                <g
                  key={`${b.personId}-${dialogueTick}`}
                  transform={`translate(${clampedX}, ${clampedY})`}
                  className="pointer-events-none"
                >
                  <rect
                    x={-bw / 2}
                    y={-22}
                    width={bw}
                    height={24}
                    rx={12}
                    fill="rgba(255, 253, 247, 0.97)"
                    stroke={b.color}
                    strokeWidth="1.7"
                  />
                  <polygon
                    points="-5,2 0,8 5,2"
                    fill="rgba(255, 253, 247, 0.97)"
                    stroke={b.color}
                    strokeWidth="1.4"
                  />
                  <text
                    x="0"
                    y="-7"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#3E2F20"
                  >
                    {display}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Compact Built-in Standard Legend (bottom-right of SVG for clean PNG/PDF export) */}
          <g transform="translate(684, 494)">
            <rect
              x="0"
              y="0"
              width="260"
              height="112"
              rx="12"
              fill="rgba(255, 253, 248, 0.94)"
              stroke="#E2D3B8"
              strokeWidth="1.4"
            />
            <text x="12" y="19" fontSize="10.5" fontWeight="800" fill="#5C4936">
              Genogram Legend
            </text>
            <g fontSize="9.5" fill="#6D5C4B" fontWeight="600">
              <rect x="12" y="28" width="11" height="11" fill="#FFF" stroke="#4A3B2C" strokeWidth="1.5" />
              <text x="28" y="37">Male</text>
              <circle cx="72" cy="33.5" r="5.5" fill="#FFF" stroke="#4A3B2C" strokeWidth="1.5" />
              <text x="83" y="37">Female</text>
              <circle cx="136" cy="33.5" r="5.5" fill="#FFF" stroke="#D96B27" strokeWidth="1.5" />
              <circle cx="136" cy="33.5" r="3.2" fill="none" stroke="#D96B27" strokeWidth="1.1" />
              <text x="147" y="37">Client (CT)</text>

              <line x1="12" y1="56" x2="36" y2="56" stroke="#34B368" strokeWidth="1.8" />
              <line x1="12" y1="60" x2="36" y2="60" stroke="#34B368" strokeWidth="1.8" />
              <text x="42" y="61">Close (Double)</text>

              <path d="M 130 58 L 134 54 L 138 62 L 142 54 L 146 62 L 150 58" fill="none" stroke="#E04F45" strokeWidth="1.8" />
              <text x="156" y="61">Conflict</text>

              <line x1="12" y1="79" x2="36" y2="79" stroke="#8D847A" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="42" y="82">Distant</text>

              <line x1="130" y1="79" x2="137" y2="79" stroke="#6C4B4B" strokeWidth="1.8" />
              <line x1="137" y1="74" x2="137" y2="84" stroke="#6C4B4B" strokeWidth="1.8" />
              <line x1="143" y1="74" x2="143" y2="84" stroke="#6C4B4B" strokeWidth="1.8" />
              <line x1="143" y1="79" x2="150" y2="79" stroke="#6C4B4B" strokeWidth="1.8" />
              <text x="156" y="82">Cutoff</text>

              <rect x="12" y="92" width="24" height="10" rx="4" fill="rgba(184,232,196,0.2)" stroke="#58A86C" strokeDasharray="3 2" />
              <text x="42" y="100">Household</text>
              <text x="112" y="100">✕ Deceased  / Sep.  // Div.</text>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
};
