import React, { useMemo, useRef, useState } from 'react';
import {
  CaseRecord,
  EcoCategory,
  EcoLink,
  EcoRelationType,
  EcoSystemNode,
  EnergyFlow,
  Person,
} from '../types/case';
import {
  ANIMAL_SPECIES_META,
  ECO_CATEGORY_META,
  ECO_RELATION_META,
  ENERGY_FLOW_META,
} from '../utils/constants';
import { buildCurvedPath, buildZigzagPath } from '../utils/svgPaths';
import { soundEngine } from '../utils/sound';
import {
  Compass,
  Link2,
  MousePointer2,
  Plus,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type EcomapSelection =
  | { kind: 'ecoSystem'; id: string }
  | { kind: 'ecoLink'; id: string }
  | { kind: 'person'; id: string }
  | null;

interface EcomapCanvasProps {
  caseData: CaseRecord;
  selection: EcomapSelection;
  onSelect: (sel: EcomapSelection) => void;
  onChangeCase: (updater: (prev: CaseRecord) => CaseRecord) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
  readOnly?: boolean;
}

const CENTER_X = 480;
const CENTER_Y = 310;
const FAMILY_RADIUS = 112;
const SYSTEM_RADIUS = 48;

export const EcomapCanvas: React.FC<EcomapCanvasProps> = ({
  caseData,
  selection,
  onSelect,
  onChangeCase,
  svgRef,
  readOnly = false,
}) => {
  const [tool, setTool] = useState<'select' | 'link'>('select');
  const [pendingSystemId, setPendingSystemId] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState<EcoCategory>('welfare');
  const [newRelType, setNewRelType] = useState<EcoRelationType>('strong');
  const [newFlow, setNewFlow] = useState<EnergyFlow>('to-family');
  const [zoom, setZoom] = useState(1);

  const draggingSysRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const householdMembers = useMemo(() => {
    const h = caseData.people.filter((p) => p.livesInHousehold);
    return h.length > 0 ? h : caseData.people.slice(0, 5);
  }, [caseData.people]);

  // Arrange mini family symbols cleanly inside the central circle
  const miniPositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const list = householdMembers;
    list.forEach((p, idx) => {
      if (list.length === 1) {
        map.set(p.id, { x: CENTER_X, y: CENTER_Y + 4 });
      } else if (list.length === 2) {
        map.set(p.id, { x: CENTER_X + (idx === 0 ? -36 : 36), y: CENTER_Y + 6 });
      } else {
        const angle = -Math.PI / 2 + (idx / list.length) * Math.PI * 2;
        const r = list.length <= 4 ? 46 : 56;
        map.set(p.id, {
          x: CENTER_X + Math.cos(angle) * r,
          y: CENTER_Y + 8 + Math.sin(angle) * (r * 0.85),
        });
      }
    });
    return map;
  }, [householdMembers]);

  const clientToSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CENTER_X, y: CENTER_Y };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * 960;
    const sy = ((clientY - rect.top) / rect.height) * 620;
    return {
      x: CENTER_X + (sx - CENTER_X) / zoom,
      y: CENTER_Y + (sy - CENTER_Y) / zoom,
    };
  };

  const handleAddEcoSystem = () => {
    soundEngine.playPop();
    const angle = (caseData.ecoSystems.length * 1.1) - 0.6;
    const rx = 315;
    const ry = 215;
    const meta = ECO_CATEGORY_META[newCategory];
    const newSys: EcoSystemNode = {
      id: `eco-${Date.now()}`,
      name: meta.buildingName,
      category: newCategory,
      x: Math.round(CENTER_X + Math.cos(angle) * rx),
      y: Math.round(CENTER_Y + Math.sin(angle) * ry),
      notes: '',
      contact: '',
    };
    onChangeCase((prev) => ({
      ...prev,
      ecoSystems: [...prev.ecoSystems, newSys],
    }));
    onSelect({ kind: 'ecoSystem', id: newSys.id });
    setTool('select');
  };

  const handleArrangeCircle = () => {
    soundEngine.playPop();
    onChangeCase((prev) => {
      const count = prev.ecoSystems.length;
      if (count === 0) return prev;
      return {
        ...prev,
        ecoSystems: prev.ecoSystems.map((sys, idx) => {
          const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
          return {
            ...sys,
            x: Math.round(CENTER_X + Math.cos(angle) * 320),
            y: Math.round(CENTER_Y + Math.sin(angle) * 215),
          };
        }),
      };
    });
  };

  const createEcoLink = (systemId: string, targetType: 'family' | 'person', personId?: string) => {
    const newLink: EcoLink = {
      id: `ecl-${Date.now()}`,
      systemId,
      targetType,
      personId,
      relationType: newRelType,
      energyFlow: newFlow,
      label: ECO_RELATION_META[newRelType].label.split('·')[0],
    };
    onChangeCase((prev) => ({
      ...prev,
      ecoLinks: [...prev.ecoLinks, newLink],
    }));
    onSelect({ kind: 'ecoLink', id: newLink.id });
    if (newRelType === 'stressful') soundEngine.playConflict();
    else soundEngine.playHeart();
    setPendingSystemId(null);
  };

  const handleSystemMouseDown = (e: React.MouseEvent, sys: EcoSystemNode) => {
    e.stopPropagation();
    if (tool === 'link') {
      setPendingSystemId(sys.id);
      soundEngine.playPop();
      return;
    }
    onSelect({ kind: 'ecoSystem', id: sys.id });
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    draggingSysRef.current = {
      id: sys.id,
      startX: pt.x,
      startY: pt.y,
      origX: sys.x,
      origY: sys.y,
    };
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!draggingSysRef.current) return;
    const drag = draggingSysRef.current;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    const nextX = Math.max(70, Math.min(890, Math.round(drag.origX + (pt.x - drag.startX))));
    const nextY = Math.max(70, Math.min(550, Math.round(drag.origY + (pt.y - drag.startY))));
    onChangeCase((prev) => ({
      ...prev,
      ecoSystems: prev.ecoSystems.map((s) => (s.id === drag.id ? { ...s, x: nextX, y: nextY } : s)),
    }));
  };

  const handleSvgMouseUp = () => {
    draggingSysRef.current = null;
  };

  const drawEnergyArrow = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    flow: EnergyFlow,
    color: string
  ) => {
    if (flow === 'none') return null;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

    const arrowAt = (t: number, flip: boolean) => {
      const x = p1.x + dx * t;
      const y = p1.y + dy * t;
      const rot = flip ? angle + 180 : angle;
      return (
        <g key={`${t}-${flip}`} transform={`translate(${x}, ${y}) rotate(${rot})`}>
          <polygon points="7,0 -5,-5 -3,0 -5,5" fill={color} />
        </g>
      );
    };

    // p1 = system, p2 = family/person
    if (flow === 'to-family') return arrowAt(0.66, false);
    if (flow === 'to-system') return arrowAt(0.34, true);
    return (
      <>
        {arrowAt(0.68, false)}
        {arrowAt(0.32, true)}
      </>
    );
  };

  return (
    <div className="relative flex flex-col w-full h-full overflow-hidden rounded-2xl border-2 border-[#E4D5BA] bg-[#FFFDF8] shadow-ac">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAF2E1] border-b border-[#E7D9BE]">
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              setTool('select');
              setPendingSystemId(null);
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

          <div className="flex items-center gap-1">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as EcoCategory)}
              className="text-xs font-semibold rounded-full px-2.5 py-1.5 border border-[#D8C7A8] bg-white text-ac-ink"
            >
              {Object.entries(ECO_CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.emoji} {v.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleAddEcoSystem}
              className="ac-pill-btn flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[#58B970] text-white hover:bg-[#46A55D] shadow-ac-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Add System
            </button>
          </div>

          <div className="h-5 w-px bg-[#DFD0B4] mx-0.5" />

          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setTool('link');
                setPendingSystemId(null);
              }}
              className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold ${
                tool === 'link'
                  ? 'bg-ac-coral text-white shadow-ac-sm'
                  : 'bg-white text-ac-ink border border-[#E2D3B8] hover:bg-[#FFF8EA]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Connect Link
            </button>
            {tool === 'link' && (
              <>
                <select
                  value={newRelType}
                  onChange={(e) => setNewRelType(e.target.value as EcoRelationType)}
                  className="text-xs font-semibold rounded-full px-2 py-1 border border-[#D8C7A8] bg-white text-ac-ink"
                >
                  {Object.entries(ECO_RELATION_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newFlow}
                  onChange={(e) => setNewFlow(e.target.value as EnergyFlow)}
                  className="text-xs font-semibold rounded-full px-2 py-1 border border-[#D8C7A8] bg-white text-ac-ink"
                >
                  {Object.entries(ENERGY_FLOW_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.arrow} {v.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
        ) : (
          <div className="text-xs font-extrabold text-[#5C4936] px-1">
            🌐 Standard Ecomap · Click an external system to inspect support details
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {!readOnly && (
            <button
              onClick={handleArrangeCircle}
              className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FFF8EA]"
            >
              <Compass className="w-3.5 h-3.5 text-ac-leaf" />
              Arrange Circle
            </button>
          )}
          <div className="flex items-center bg-white border border-[#E2D3B8] rounded-full px-1">
            <button onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))} className="p-1 hover:text-ac-leaf">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-bold w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))} className="p-1 hover:text-ac-leaf">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setZoom(1)} className="p-1 hover:text-ac-leaf" title="Reset zoom">
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {tool === 'link' && (
        <div className="no-print bg-[#FFF4D6] border-b border-[#ECD8A2] px-4 py-1.5 text-xs font-semibold text-[#7A5414] flex items-center justify-between">
          <span>
            {pendingSystemId
              ? '👉 Click the center [Family System] circle or an individual [Family Member] inside to finish.'
              : '👉 First click an outer [External System] circle to connect.'}
          </span>
          <button
            onClick={() => {
              setTool('select');
              setPendingSystemId(null);
            }}
            className="underline text-[#8C5A10]"
          >
            Done / Cancel
          </button>
        </div>
      )}

      {/* Ecomap SVG */}
      <div className="relative flex-1 grid-paper overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 960 620"
          className="w-full h-full select-none"
          onMouseDown={() => onSelect(null)}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={handleSvgMouseUp}
        >
          <g>
            <text x="24" y="30" fontSize="15" fontWeight="800" fill="#4A3B2C">
              Ecomap · {caseData.title}
            </text>
            <text x="24" y="48" fontSize="11" fill="#8C7A66">
              Household &amp; external support links and energy flow
            </text>
          </g>

          <g transform={`translate(${CENTER_X}, ${CENTER_Y}) scale(${zoom}) translate(${-CENTER_X}, ${-CENTER_Y})`}>
            {/* 1. Eco Relationship Links */}
            {caseData.ecoLinks.map((link) => {
              const sys = caseData.ecoSystems.find((s) => s.id === link.systemId);
              if (!sys) return null;

              let targetPt = { x: CENTER_X, y: CENTER_Y };
              let trimTarget = FAMILY_RADIUS;
              if (link.targetType === 'person' && link.personId) {
                const mini = miniPositions.get(link.personId);
                if (mini) {
                  targetPt = mini;
                  trimTarget = 19;
                }
              }

              const dx = targetPt.x - sys.x;
              const dy = targetPt.y - sys.y;
              const dist = Math.hypot(dx, dy) || 1;
              const ux = dx / dist;
              const uy = dy / dist;

              const p1 = { x: sys.x + ux * SYSTEM_RADIUS, y: sys.y + uy * SYSTEM_RADIUS };
              const p2 = { x: targetPt.x - ux * trimTarget, y: targetPt.y - uy * trimTarget };

              const meta = ECO_RELATION_META[link.relationType];
              const isSelected = selection?.kind === 'ecoLink' && selection.id === link.id;
              const straight = buildCurvedPath(p1, p2, 0, 0);

              return (
                <g
                  key={link.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'ecoLink', id: link.id });
                  }}
                >
                  <path d={straight.d} fill="none" stroke="transparent" strokeWidth="16" />

                  {link.relationType === 'stressful' ? (
                    <path
                      d={buildZigzagPath(p1, p2, 6.5, 13, 0)}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={isSelected ? 3.4 : 2.4}
                    />
                  ) : (
                    <path
                      d={straight.d}
                      fill="none"
                      stroke={isSelected ? '#D97706' : meta.color}
                      strokeWidth={
                        link.relationType === 'strong'
                          ? isSelected
                            ? 5.2
                            : 4.2
                          : isSelected
                            ? 3.2
                            : 2.2
                      }
                      strokeDasharray={link.relationType === 'weak' ? '7 6' : undefined}
                    />
                  )}

                  {link.relationType === 'cutoff' && (
                    <g
                      transform={`translate(${straight.mid.x}, ${straight.mid.y}) rotate(${(straight.angle * 180) / Math.PI})`}
                    >
                      <rect x="-7" y="-9" width="14" height="18" fill="#FFFDF8" />
                      <line x1="-6" y1="-9" x2="-6" y2="9" stroke={meta.color} strokeWidth="2.5" />
                      <line x1="6" y1="-9" x2="6" y2="9" stroke={meta.color} strokeWidth="2.5" />
                    </g>
                  )}

                  {/* Energy Flow Arrow */}
                  {link.relationType !== 'cutoff' && drawEnergyArrow(p1, p2, link.energyFlow, meta.color)}

                  {/* Midpoint Label */}
                  {link.label && (
                    <g transform={`translate(${straight.mid.x}, ${straight.mid.y - 11})`}>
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
                      <text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={meta.color}>
                        {link.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* 2. Central Family System Circle */}
            <g
              className={tool === 'link' && pendingSystemId ? 'cursor-pointer' : ''}
              onClick={(e) => {
                if (tool === 'link' && pendingSystemId) {
                  e.stopPropagation();
                  createEcoLink(pendingSystemId, 'family');
                }
              }}
            >
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={FAMILY_RADIUS}
                fill="#F4FBF5"
                stroke={tool === 'link' && pendingSystemId ? '#F59E0B' : '#4E9F63'}
                strokeWidth={tool === 'link' && pendingSystemId ? 4 : 3}
              />
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={FAMILY_RADIUS - 8}
                fill="none"
                stroke="#B9E2C3"
                strokeWidth="1.5"
                strokeDasharray="6 5"
              />
              <text
                x={CENTER_X}
                y={CENTER_Y - FAMILY_RADIUS + 26}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="800"
                fill="#357A47"
              >
                Family System (Household)
              </text>

              {/* Mini household genogram nodes inside */}
              {householdMembers.map((p: Person) => {
                const pos = miniPositions.get(p.id);
                if (!pos) return null;
                const isSelected = selection?.kind === 'person' && selection.id === p.id;
                const stroke = isSelected ? '#368F4D' : p.isClient ? '#D96B27' : '#4A3B2C';
                return (
                  <g
                    key={p.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (tool === 'link' && pendingSystemId) {
                        createEcoLink(pendingSystemId, 'person', p.id);
                      } else {
                        onSelect({ kind: 'person', id: p.id });
                      }
                    }}
                  >
                    {p.gender === 'male' ? (
                      <rect
                        x="-15"
                        y="-15"
                        width="30"
                        height="30"
                        rx="3"
                        fill="#FFFFFF"
                        stroke={stroke}
                        strokeWidth={p.isClient ? 2.5 : 2}
                      />
                    ) : (
                      <circle
                        r="15"
                        fill="#FFFFFF"
                        stroke={stroke}
                        strokeWidth={p.isClient ? 2.5 : 2}
                      />
                    )}
                    {p.isClient && p.gender === 'female' && (
                      <circle r="11.5" fill="none" stroke={stroke} strokeWidth="1.2" />
                    )}
                    {p.isClient && p.gender === 'male' && (
                      <rect x="-11.5" y="-11.5" width="23" height="23" rx="2" fill="none" stroke={stroke} strokeWidth="1.2" />
                    )}
                    <text x="0" y="4" textAnchor="middle" fontSize="11">
                      {ANIMAL_SPECIES_META[p.species].emoji}
                    </text>
                    <text x="0" y="27" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#3E3024">
                      {p.name.split(/\s+/)[0]}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* 3. External System Nodes */}
            {caseData.ecoSystems.map((sys) => {
              const meta = ECO_CATEGORY_META[sys.category];
              const isSelected = selection?.kind === 'ecoSystem' && selection.id === sys.id;
              const isPending = pendingSystemId === sys.id;
              return (
                <g
                  key={sys.id}
                  transform={`translate(${sys.x}, ${sys.y})`}
                  className="cursor-grab active:cursor-grabbing"
                  onMouseDown={(e) => handleSystemMouseDown(e, sys)}
                >
                  {(isSelected || isPending) && (
                    <circle
                      r={SYSTEM_RADIUS + 8}
                      fill={isPending ? 'rgba(245, 158, 11, 0.16)' : 'rgba(88, 185, 112, 0.16)'}
                      stroke={isPending ? '#F59E0B' : meta.color}
                      strokeWidth="2"
                      strokeDasharray="5 4"
                    />
                  )}
                  <circle
                    r={SYSTEM_RADIUS}
                    fill="#FFFFFF"
                    stroke={meta.color}
                    strokeWidth={isSelected ? 3.5 : 2.5}
                  />
                  <circle r={SYSTEM_RADIUS - 5} fill={meta.color} opacity="0.1" />
                  <text x="0" y="-12" textAnchor="middle" fontSize="18">
                    {meta.emoji}
                  </text>
                  <text x="0" y="8" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#3B2E22">
                    {sys.name.length > 15 ? `${sys.name.slice(0, 14)}…` : sys.name}
                  </text>
                  <text x="0" y="23" textAnchor="middle" fontSize="8.5" fontWeight="600" fill={meta.color}>
                    {meta.label.split('·')[0].trim()}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Compact Built-in Ecomap Legend */}
          <g transform="translate(694, 504)">
            <rect
              x="0"
              y="0"
              width="250"
              height="102"
              rx="12"
              fill="rgba(255, 253, 248, 0.94)"
              stroke="#E2D3B8"
              strokeWidth="1.4"
            />
            <text x="12" y="19" fontSize="10.5" fontWeight="800" fill="#5C4936">
              Ecomap Legend
            </text>
            <g fontSize="9.5" fill="#6D5C4B" fontWeight="600">
              <line x1="12" y1="36" x2="38" y2="36" stroke="#2E9E5B" strokeWidth="3.8" />
              <text x="45" y="39">Strong Support</text>

              <line x1="130" y1="36" x2="156" y2="36" stroke="#5A7890" strokeWidth="2" />
              <text x="163" y="39">Moderate</text>

              <line x1="12" y1="56" x2="38" y2="56" stroke="#948B80" strokeWidth="2" strokeDasharray="5 4" />
              <text x="45" y="59">Weak / Tenuous</text>

              <path d="M 130 56 L 135 52 L 140 60 L 145 52 L 150 60 L 155 56" fill="none" stroke="#DF4E45" strokeWidth="2" />
              <text x="163" y="59">Stressful</text>

              <text x="12" y="84" fill="#5C4936">
                → Resource / Energy Flow   ↔ Mutual Exchange
              </text>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
};
