import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CaseRecord, VillageTimeOfDay } from '../types/case';
import {
  createInitialVillageWorld,
  stepVillageWorld,
  triggerCharacterGreeting,
  triggerGatherAtSquare,
  VillageWorldState,
  WORLD_H,
  WORLD_W,
} from '../village/simulation';
import { OverlayMode, renderVillageWorld } from '../village/renderer';
import { CameraPreset, ThreeVillageScene } from '../village/threeVillage';
import { soundEngine } from '../utils/sound';
import {
  Box,
  Building2,
  Camera,
  Layers,
  MessageCircle,
  Moon,
  Music,
  Pause,
  Play,
  Sun,
  Sunrise,
  Sunset,
  Users,
  Volume2,
  VolumeX,
  Waypoints,
} from 'lucide-react';

export type VillageSelection =
  | { kind: 'person'; id: string }
  | { kind: 'ecoSystem'; id: string }
  | null;

interface VillageCanvasProps {
  caseData: CaseRecord;
  selection: VillageSelection;
  onSelect: (sel: VillageSelection) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export const VillageCanvas: React.FC<VillageCanvasProps> = ({
  caseData,
  selection,
  onSelect,
  canvasRef,
}) => {
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [webglError, setWebglError] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('default');
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState<VillageTimeOfDay>('afternoon');
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('all');
  const [showEcoBuildings, setShowEcoBuildings] = useState(true);
  const [showSpeechBubbles, setShowSpeechBubbles] = useState(true);
  const [soundOn, setSoundOn] = useState(soundEngine.isEnabled());
  const [bgmOn, setBgmOn] = useState(soundEngine.isBgmPlaying());

  const worldRef = useRef<VillageWorldState | null>(null);
  const threeSceneRef = useRef<ThreeVillageScene | null>(null);
  const canvas3DRef = useRef<HTMLCanvasElement | null>(null);
  const canvas2DRef = useRef<HTMLCanvasElement | null>(null);
  const caseDataRef = useRef(caseData);
  const optsRef = useRef({
    renderMode,
    isPlaying,
    speed,
    timeOfDay,
    overlayMode,
    showEcoBuildings,
    showSpeechBubbles,
    selection,
  });

  caseDataRef.current = caseData;
  optsRef.current = {
    renderMode,
    isPlaying,
    speed,
    timeOfDay,
    overlayMode,
    showEcoBuildings,
    showSpeechBubbles,
    selection,
  };

  // Keep parent canvasRef pointed at the currently visible canvas (3D or 2D)
  useEffect(() => {
    const activeCanvas = renderMode === '3d' && !webglError ? canvas3DRef.current : canvas2DRef.current;
    (canvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = activeCanvas;
  }, [renderMode, webglError, canvasRef]);

  // Re-sync world agents & buildings whenever caseData changes (live reaction to edits!)
  useEffect(() => {
    worldRef.current = createInitialVillageWorld(caseData, worldRef.current || undefined);
  }, [caseData]);

  // Initialize / dispose Three.js 3D scene when in 3D mode
  useEffect(() => {
    if (renderMode !== '3d' || webglError) return;
    const canvas = canvas3DRef.current;
    if (!canvas) return;

    let sceneCtrl: ThreeVillageScene | null = null;
    try {
      sceneCtrl = new ThreeVillageScene(canvas);
      threeSceneRef.current = sceneCtrl;
      (canvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = canvas;
    } catch (err) {
      console.error('3D WebGL initialization failed, falling back to 2D:', err);
      setWebglError(true);
      setRenderMode('2d');
      return;
    }

    const parent = canvas.parentElement;
    const ro = parent
      ? new ResizeObserver(() => {
          sceneCtrl?.resize();
        })
      : null;
    if (parent && ro) ro.observe(parent);

    return () => {
      ro?.disconnect();
      sceneCtrl?.dispose();
      threeSceneRef.current = null;
    };
  }, [renderMode, webglError, canvasRef]);

  // Main 60fps animation loop (unified simulation -> 3D or 2D renderer)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const world = worldRef.current;
      const o = optsRef.current;

      if (world) {
        if (o.isPlaying) {
          stepVillageWorld(world, caseDataRef.current, rawDt * o.speed, o.timeOfDay === 'night');
        }

        const renderOpts = {
          timeOfDay: o.timeOfDay,
          overlayMode: o.overlayMode,
          selectedPersonId: o.selection?.kind === 'person' ? o.selection.id : null,
          selectedSystemId: o.selection?.kind === 'ecoSystem' ? o.selection.id : null,
          showEcoBuildings: o.showEcoBuildings,
          showSpeechBubbles: o.showSpeechBubbles,
        };

        if (o.renderMode === '3d' && threeSceneRef.current) {
          threeSceneRef.current.render(world, caseDataRef.current, renderOpts);
        } else if (o.renderMode === '2d' && canvas2DRef.current) {
          const canvas = canvas2DRef.current;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const scaleX = canvas.width / WORLD_W;
            const scaleY = canvas.height / WORLD_H;
            ctx.scale(scaleX, scaleY);
            renderVillageWorld(ctx, world, caseDataRef.current, renderOpts);
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // --- 3D Pointer Interaction (Raycast Click & Drag Characters; Empty ground orbits camera) ---
  const handle3DPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const world = worldRef.current;
    const scene = threeSceneRef.current;
    if (!world || !scene) return;

    const hit = scene.hitTest(e.clientX, e.clientY);
    if (hit?.kind === 'person') {
      world.draggedPersonId = hit.id;
      scene.setOrbitEnabled(false);
      onSelect({ kind: 'person', id: hit.id });
      const person = caseData.people.find((p) => p.id === hit.id);
      if (person) {
        triggerCharacterGreeting(world, person, caseData);
      }
      return;
    }

    if (hit?.kind === 'ecoSystem') {
      soundEngine.playPop();
      onSelect({ kind: 'ecoSystem', id: hit.id });
      return;
    }
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const scene = threeSceneRef.current;
    if (!world || !scene || !world.draggedPersonId) return;

    const pt = scene.projectToWorldCoords(e.clientX, e.clientY);
    if (!pt) return;
    const v = world.villagers.find((a) => a.personId === world.draggedPersonId);
    if (v) {
      v.x = Math.max(100, Math.min(WORLD_W - 100, pt.wx));
      v.y = Math.max(115, Math.min(WORLD_H - 85, pt.wy));
      v.targetX = v.x;
      v.targetY = v.y;
    }
  };

  const handle3DPointerUp = () => {
    if (worldRef.current) {
      worldRef.current.draggedPersonId = null;
    }
    threeSceneRef.current?.setOrbitEnabled(true);
  };

  // --- 2D Mouse Interaction ---
  const toWorldCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvas2DRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * WORLD_W,
      y: ((e.clientY - rect.top) / rect.height) * WORLD_H,
    };
  };

  const handle2DMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world) return;
    const pt = toWorldCoords(e);

    const sorted = [...world.villagers].sort((a, b) => b.y - a.y);
    for (const v of sorted) {
      const dx = pt.x - v.x;
      const dy = pt.y - (v.y - 24);
      if (Math.hypot(dx, dy) < 34) {
        world.draggedPersonId = v.personId;
        onSelect({ kind: 'person', id: v.personId });
        const person = caseData.people.find((p) => p.id === v.personId);
        if (person) {
          triggerCharacterGreeting(world, person, caseData);
        }
        return;
      }
    }

    if (showEcoBuildings) {
      for (const b of world.buildings) {
        if (Math.abs(pt.x - b.x) < 46 && Math.abs(pt.y - (b.y - 10)) < 42) {
          soundEngine.playPop();
          onSelect({ kind: 'ecoSystem', id: b.systemId });
          return;
        }
      }
    }

    onSelect(null);
  };

  const handle2DMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world || !world.draggedPersonId) return;
    const pt = toWorldCoords(e);
    const v = world.villagers.find((a) => a.personId === world.draggedPersonId);
    if (v) {
      v.x = Math.max(100, Math.min(WORLD_W - 100, pt.x));
      v.y = Math.max(115, Math.min(WORLD_H - 85, pt.y));
      v.targetX = v.x;
      v.targetY = v.y;
    }
  };

  const handle2DMouseUp = () => {
    if (worldRef.current) {
      worldRef.current.draggedPersonId = null;
    }
  };

  const stats = useMemo(() => {
    const closeCount = caseData.emotionalLinks.filter(
      (l) => l.type === 'very-close' || l.type === 'close'
    ).length;
    const conflictCount = caseData.emotionalLinks.filter((l) => l.type === 'conflict').length;
    const cutoffCount = caseData.emotionalLinks.filter((l) => l.type === 'cutoff').length;
    const supportEco = caseData.ecoLinks.filter(
      (l) => l.relationType === 'strong' || l.relationType === 'moderate'
    ).length;
    const stressEco = caseData.ecoLinks.filter((l) => l.relationType === 'stressful').length;
    return { closeCount, conflictCount, cutoffCount, supportEco, stressEco };
  }, [caseData]);

  const toggleSound = () => {
    const next = !soundOn;
    soundEngine.setEnabled(next);
    setSoundOn(next);
    if (!next) setBgmOn(false);
  };

  const toggleBgm = () => {
    if (!soundOn) {
      soundEngine.setEnabled(true);
      setSoundOn(true);
    }
    const playing = soundEngine.toggleBgm();
    setBgmOn(playing);
  };

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    soundEngine.playPop();
    setCameraPreset(preset);
    threeSceneRef.current?.setCameraPreset(preset);
  };

  return (
    <div className="relative flex flex-col w-full h-full overflow-hidden rounded-2xl border-2 border-[#D9C7A5] bg-[#6BC4DE] shadow-ac">
      {/* Top Cozy Village Controls */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAF2E1] border-b border-[#E5D7BC]">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3D / 2D Mode Switcher */}
          {!webglError && (
            <div className="flex items-center bg-white border border-[#DECFA9] rounded-full p-0.5 text-[11px] font-extrabold shadow-ac-sm">
              <button
                onClick={() => {
                  soundEngine.playHeart();
                  setRenderMode('3d');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                  renderMode === '3d'
                    ? 'bg-gradient-to-r from-[#58B970] to-[#3B9A53] text-white'
                    : 'text-[#7C6853] hover:bg-[#FAF2E1]'
                }`}
                title="3D Paper-Clay Characters & Island Diorama"
              >
                <Box className="w-3 h-3" />
                3D Village
              </button>
              <button
                onClick={() => {
                  soundEngine.playPop();
                  setRenderMode('2d');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                  renderMode === '2d'
                    ? 'bg-[#8C6239] text-white'
                    : 'text-[#7C6853] hover:bg-[#FAF2E1]'
                }`}
                title="Classic 2D Illustrated Village"
              >
                <Layers className="w-3 h-3" />
                2D Village
              </button>
            </div>
          )}

          <button
            onClick={() => setIsPlaying((p) => !p)}
            className={`ac-pill-btn flex items-center gap-1 px-3 py-1.5 text-xs font-bold ${
              isPlaying
                ? 'bg-ac-leaf text-white shadow-ac-sm'
                : 'bg-amber-500 text-white shadow-ac-sm'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          {/* Speed selector */}
          <div className="flex items-center bg-white border border-[#E2D3B8] rounded-full p-0.5 text-[11px] font-bold">
            {[0.5, 1, 1.8].map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded-full ${
                  speed === s ? 'bg-[#58B970] text-white' : 'text-ac-ink hover:bg-[#FAF2E1]'
                }`}
              >
                {s === 1.8 ? 'Fast' : `${s}x`}
              </button>
            ))}
          </div>

          <button
            onClick={() => worldRef.current && triggerGatherAtSquare(worldRef.current, caseData)}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#FFF2CC] border border-[#E6C973] text-[#7D5813] hover:bg-[#FFE9AA]"
            title="Gather all residents in the central plaza to observe interactions at once"
          >
            <Users className="w-3.5 h-3.5" />
            Gather Plaza
          </button>

          <div className="h-5 w-px bg-[#DFD0B4] mx-0.5" />

          {/* Relationship overlay mode */}
          <div className="flex items-center gap-1 bg-white border border-[#E2D3B8] rounded-full px-2 py-1 text-[11px] font-bold">
            <Waypoints className="w-3.5 h-3.5 text-ac-leaf" />
            <select
              value={overlayMode}
              onChange={(e) => setOverlayMode(e.target.value as OverlayMode)}
              className="bg-transparent outline-none text-ac-ink cursor-pointer"
            >
              <option value="all">Lines: Show All</option>
              <option value="selected">Lines: Selected Only</option>
              <option value="none">Lines: Hidden</option>
            </select>
          </div>

          <button
            onClick={() => setShowEcoBuildings((v) => !v)}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border ${
              showEcoBuildings
                ? 'bg-[#E9FBF0] border-[#9AD8B1] text-[#286B3E]'
                : 'bg-white border-[#E2D3B8] text-stone-500'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Buildings
          </button>

          <button
            onClick={() => setShowSpeechBubbles((v) => !v)}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border ${
              showSpeechBubbles
                ? 'bg-[#E9FBF0] border-[#9AD8B1] text-[#286B3E]'
                : 'bg-white border-[#E2D3B8] text-stone-500'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Bubbles
          </button>
        </div>

        {/* Camera Presets (3D), Time of Day & Cozy Audio */}
        <div className="flex items-center gap-1.5">
          {renderMode === '3d' && !webglError && (
            <div className="flex items-center gap-0.5 bg-white border border-[#E2D3B8] rounded-full px-1.5 py-0.5 text-[10.5px] font-bold">
              <Camera className="w-3 h-3 text-[#7C6853] mr-0.5" />
              {(
                [
                  ['default', 'Default'],
                  ['closeup', 'Close'],
                  ['top', 'Top'],
                  ['side', 'Side'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => handleSelectCameraPreset(key)}
                  className={`px-1.5 py-0.5 rounded-full transition-colors ${
                    cameraPreset === key
                      ? 'bg-[#58B970] text-white'
                      : 'text-[#7C6853] hover:bg-[#FAF2E1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center bg-white border border-[#E2D3B8] rounded-full p-0.5">
            {(
              [
                ['morning', Sunrise, 'Morning'],
                ['afternoon', Sun, 'Afternoon'],
                ['sunset', Sunset, 'Sunset'],
                ['night', Moon, 'Night'],
              ] as const
            ).map(([key, Icon, title]) => (
              <button
                key={key}
                onClick={() => setTimeOfDay(key)}
                title={title}
                className={`p-1.5 rounded-full transition-colors ${
                  timeOfDay === key
                    ? 'bg-[#F7C948] text-[#5C3D22]'
                    : 'text-[#8C7862] hover:bg-[#FAF2E1]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          <button
            onClick={toggleBgm}
            className={`ac-pill-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold border ${
              bgmOn
                ? 'bg-[#FEF3C7] border-[#EAB308] text-[#854D0E]'
                : 'bg-white border-[#E2D3B8] text-ac-ink hover:bg-[#FAF2E1]'
            }`}
            title="Toggle relaxing village BGM"
          >
            <Music className="w-3.5 h-3.5" />
            BGM
          </button>

          <button
            onClick={toggleSound}
            className="ac-pill-btn p-1.5 bg-white border border-[#E2D3B8] text-ac-ink hover:bg-[#FAF2E1]"
            title={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-ac-leaf" /> : <VolumeX className="w-4 h-4 text-stone-400" />}
          </button>
        </div>
      </div>

      {/* Interactive Live 3D / 2D Canvas */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-[#6BC4DE]">
        {renderMode === '3d' && !webglError ? (
          <canvas
            ref={canvas3DRef}
            onPointerDown={handle3DPointerDown}
            onPointerMove={handle3DPointerMove}
            onPointerUp={handle3DPointerUp}
            onPointerLeave={handle3DPointerUp}
            className="w-full h-full block cursor-grab active:cursor-grabbing select-none"
          />
        ) : (
          <canvas
            ref={canvas2DRef}
            width={WORLD_W}
            height={WORLD_H}
            onMouseDown={handle2DMouseDown}
            onMouseMove={handle2DMouseMove}
            onMouseUp={handle2DMouseUp}
            onMouseLeave={handle2DMouseUp}
            className="w-full h-full object-contain cursor-pointer select-none"
          />
        )}

        {/* Floating Live Relationship Summary Pill (bottom-left) */}
        <div className="no-print absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFDF7]/95 border-2 border-[#E2D3B8] shadow-ac-sm text-[11px] font-bold text-ac-ink">
          <span className="text-[#2E9E5B]">♥ Close {stats.closeCount}</span>
          <span className="text-[#E04F45]">⚡ Conflict {stats.conflictCount}</span>
          <span className="text-[#755353]">🚧 Cutoff {stats.cutoffCount}</span>
          <span className="text-[#D4C3A3]">|</span>
          <span className="text-[#3A8F58]">🌿 Support {stats.supportEco}</span>
          {stats.stressEco > 0 && <span className="text-[#D9534F]">💧 Stress {stats.stressEco}</span>}
        </div>

        {/* Helpful Interaction Hint (bottom-right) */}
        <div className="no-print absolute bottom-3 right-3 hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFDF7]/92 border border-[#E2D3B8] text-[10.5px] font-semibold text-[#7A6652]">
          {renderMode === '3d' ? (
            <span>
              💡 <strong>Drag residents</strong> · <strong>Drag/scroll</strong> to orbit 3D
            </span>
          ) : (
            <span>
              💡 <strong>Click</strong> to greet · <strong>Drag</strong> near others
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
