import {
  CaseRecord,
  EcoCategory,
  Person,
  VillageTimeOfDay,
} from '../types/case';
import { ECO_CATEGORY_META, EMOTIONAL_RELATION_META, ECO_RELATION_META } from '../utils/constants';
import {
  BuildingSpot,
  HOUSE_X,
  HOUSE_Y,
  Particle,
  VillageWorldState,
  VillagerAgent,
  WORLD_H,
  WORLD_W,
} from './simulation';

export type OverlayMode = 'all' | 'selected' | 'none';

export interface RenderOptions {
  timeOfDay: VillageTimeOfDay;
  overlayMode: OverlayMode;
  selectedPersonId: string | null;
  selectedSystemId: string | null;
  showEcoBuildings: boolean;
  showSpeechBubbles: boolean;
}

const TIME_PALETTES: Record<
  VillageTimeOfDay,
  { water: string; sand: string; grass: string; grassDark: string; tint: string; isNight: boolean }
> = {
  morning: {
    water: '#7CCCE0',
    sand: '#F5E4B8',
    grass: '#95D68A',
    grassDark: '#82C777',
    tint: 'rgba(255, 252, 232, 0.05)',
    isNight: false,
  },
  afternoon: {
    water: '#67C2DC',
    sand: '#F4DFAA',
    grass: '#8AD07C',
    grassDark: '#78BF6A',
    tint: 'rgba(255, 235, 190, 0.06)',
    isNight: false,
  },
  sunset: {
    water: '#5D9EB8',
    sand: '#E8C594',
    grass: '#86B86D',
    grassDark: '#74A55D',
    tint: 'rgba(244, 134, 82, 0.16)',
    isNight: false,
  },
  night: {
    water: '#2F5C7A',
    sand: '#9A937D',
    grass: '#4C7E5A',
    grassDark: '#416F4E',
    tint: 'rgba(24, 38, 76, 0.28)',
    isNight: true,
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderVillageWorld(
  ctx: CanvasRenderingContext2D,
  world: VillageWorldState,
  caseData: CaseRecord,
  opts: RenderOptions
): void {
  const pal = TIME_PALETTES[opts.timeOfDay];
  const t = world.time;

  // 1. Ocean background + animated water waves
  ctx.fillStyle = pal.water;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 12; row++) {
    const wy = 28 + row * 64;
    const shift = Math.sin(t * 1.1 + row) * 14;
    for (let col = 0; col < 6; col++) {
      const wx = 40 + col * 210 + shift;
      ctx.beginPath();
      ctx.arc(wx, wy, 14, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }

  // 2. Sandy beach island contour
  ctx.save();
  ctx.fillStyle = pal.sand;
  drawRoundedRect(ctx, 42, 34, WORLD_W - 84, WORLD_H - 68, 96);
  ctx.fill();

  // Gentle shoreline foam pulse
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4 + Math.sin(t * 2) * 1.4;
  drawRoundedRect(ctx, 36, 28, WORLD_W - 72, WORLD_H - 56, 100);
  ctx.stroke();

  // 3. Lush Animal Crossing Meadow Grass
  ctx.fillStyle = pal.grass;
  drawRoundedRect(ctx, 64, 52, WORLD_W - 128, WORLD_H - 104, 78);
  ctx.fill();

  // Signature AC subtle triangle grass pattern
  ctx.save();
  drawRoundedRect(ctx, 64, 52, WORLD_W - 128, WORLD_H - 104, 78);
  ctx.clip();

  ctx.fillStyle = pal.grassDark;
  for (let gx = 90; gx < WORLD_W - 80; gx += 58) {
    for (let gy = 76; gy < WORLD_H - 70; gy += 52) {
      const ox = (Math.floor(gy / 52) % 2) * 28;
      ctx.beginPath();
      ctx.moveTo(gx + ox, gy - 6);
      ctx.lineTo(gx + ox - 7, gy + 5);
      ctx.lineTo(gx + ox + 7, gy + 5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Cozy village pond (bottom-left-center)
  ctx.save();
  ctx.translate(290, 585);
  ctx.fillStyle = '#E5D3A6';
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 34, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.water;
  ctx.beginPath();
  ctx.ellipse(0, 0, 50, 27, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Water lily
  ctx.fillStyle = '#62B870';
  ctx.beginPath();
  ctx.arc(-16, -4, 8, 0.3, Math.PI * 2 - 0.3);
  ctx.lineTo(-16, -4);
  ctx.fill();
  ctx.fillStyle = '#F7A1B8';
  ctx.beginPath();
  ctx.arc(-16, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Curved Cream Dirt Paths from Central Plaza to External Buildings
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#EFE0BA';
  ctx.lineWidth = 30;
  if (opts.showEcoBuildings) {
    world.buildings.forEach((b) => {
      ctx.beginPath();
      ctx.moveTo(HOUSE_X, HOUSE_Y + 62);
      const cx = (HOUSE_X + b.x) / 2;
      const cy = (HOUSE_Y + 62 + b.doorY) / 2 + 18;
      ctx.quadraticCurveTo(cx, cy, b.doorX, b.doorY);
      ctx.stroke();
    });
  }

  // Central plaza circle
  ctx.fillStyle = '#EFE0BA';
  ctx.beginPath();
  ctx.ellipse(HOUSE_X, HOUSE_Y + 70, 155, 86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle decorative brick rim on plaza
  ctx.strokeStyle = '#DFC99B';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(HOUSE_X, HOUSE_Y + 70, 148, 80, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Memorial Starlight Garden (if any deceased member exists)
  if (caseData.people.some((p) => p.isDeceased)) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 224, 0.35)';
    ctx.beginPath();
    ctx.ellipse(HOUSE_X, 148, 128, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 150, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '700 11px Inter, "Segoe UI", sans-serif';
    ctx.fillStyle = opts.timeOfDay === 'night' ? '#FFF4C2' : '#7C6843';
    ctx.textAlign = 'center';
    ctx.fillText('✨ Memorial Garden ✨', HOUSE_X, 114);
    ctx.restore();
  }

  // 5. Flowers on the meadow
  world.flowers.forEach((f) => {
    const sway = Math.sin(t * 2.2 + f.swayOffset) * 1.8;
    ctx.save();
    ctx.translate(f.x + sway, f.y);
    ctx.fillStyle = f.color;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 3.5, Math.sin(a) * 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#F7C948';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // 6. Ground Relationship Overlay (underneath characters so it feels grounded!)
  if (opts.overlayMode !== 'none') {
    drawRelationshipOverlays(ctx, world, caseData, opts);
  }

  ctx.restore(); // end grass clip
  ctx.restore();

  // 7. Depth-sorted entities (Trees, Cottage, Eco Buildings, Villagers) by Y coordinate!
  type RenderItem = { y: number; draw: () => void };
  const renderQueue: RenderItem[] = [];

  // Trees
  world.trees.forEach((tr) => {
    renderQueue.push({
      y: tr.y,
      draw: () => drawTree(ctx, tr.x, tr.y, tr.scale, t + tr.swayOffset, tr.fruitColor),
    });
  });

  // Central Family Cottage (Household)
  renderQueue.push({
    y: HOUSE_Y + 14,
    draw: () => drawFamilyCottage(ctx, HOUSE_X, HOUSE_Y, pal.isNight || opts.timeOfDay === 'sunset', caseData),
  });

  // External System Buildings
  if (opts.showEcoBuildings) {
    world.buildings.forEach((b) => {
      renderQueue.push({
        y: b.y + 12,
        draw: () =>
          drawEcoBuilding(
            ctx,
            b,
            pal.isNight || opts.timeOfDay === 'sunset',
            opts.selectedSystemId === b.systemId
          ),
      });
    });
  }

  // Villagers
  const personMap = new Map<string, Person>();
  caseData.people.forEach((p) => personMap.set(p.id, p));

  world.villagers.forEach((v) => {
    const person = personMap.get(v.personId);
    if (!person) return;
    renderQueue.push({
      y: v.y,
      draw: () =>
        drawVillager(
          ctx,
          v,
          person,
          t,
          opts.selectedPersonId === person.id,
          world.draggedPersonId === person.id
        ),
    });
  });

  renderQueue.sort((a, b) => a.y - b.y);
  renderQueue.forEach((item) => item.draw());

  // 8. Floating Particles (hearts, notes, lightning, orbs, smoke, fireflies)
  world.particles.forEach((pt) => drawParticle(ctx, pt));

  // 9. Speech Bubbles (always rendered on top for crystal-clear readability)
  if (opts.showSpeechBubbles) {
    world.villagers.forEach((v) => {
      if (v.speechText && v.speechTimer > 0) {
        drawSpeechBubble(ctx, v.x, v.y - 68 - v.bounceOffset, v.speechText, Math.min(1, v.speechTimer * 2));
      }
    });
  }

  // 10. Atmospheric time-of-day tint overlay
  ctx.fillStyle = pal.tint;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}

function drawRelationshipOverlays(
  ctx: CanvasRenderingContext2D,
  world: VillageWorldState,
  caseData: CaseRecord,
  opts: RenderOptions
) {
  const agentMap = new Map<string, VillagerAgent>();
  world.villagers.forEach((v) => agentMap.set(v.personId, v));

  // A) Ecomap ground pathways/glows
  if (opts.showEcoBuildings) {
    caseData.ecoLinks.forEach((link) => {
      if (
        opts.overlayMode === 'selected' &&
        opts.selectedSystemId !== link.systemId &&
        !(link.targetType === 'person' && link.personId === opts.selectedPersonId)
      ) {
        return;
      }

      const b = world.buildings.find((bb) => bb.systemId === link.systemId);
      if (!b) return;
      let tx = HOUSE_X;
      let ty = HOUSE_Y + 45;
      if (link.targetType === 'person' && link.personId) {
        const ag = agentMap.get(link.personId);
        if (ag) {
          tx = ag.x;
          ty = ag.y;
        }
      }

      const meta = ECO_RELATION_META[link.relationType];
      ctx.save();
      ctx.strokeStyle = meta.color;
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = link.relationType === 'strong' ? 4.5 : 2.5;
      if (link.relationType === 'weak') ctx.setLineDash([7, 7]);
      if (link.relationType === 'stressful') {
        drawCanvasZigzag(ctx, b.doorX, b.doorY, tx, ty, 6, 15);
      } else {
        ctx.beginPath();
        ctx.moveTo(b.doorX, b.doorY);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // B) Interpersonal emotional relationship lines
  caseData.emotionalLinks.forEach((link) => {
    if (
      opts.overlayMode === 'selected' &&
      opts.selectedPersonId !== link.sourceId &&
      opts.selectedPersonId !== link.targetId
    ) {
      return;
    }

    const a = agentMap.get(link.sourceId);
    const b = agentMap.get(link.targetId);
    if (!a || !b) return;

    const meta = EMOTIONAL_RELATION_META[link.type];
    ctx.save();
    ctx.strokeStyle = meta.color;
    ctx.globalAlpha = 0.72;

    if (link.type === 'conflict') {
      ctx.lineWidth = 3;
      drawCanvasZigzag(ctx, a.x, a.y - 6, b.x, b.y - 6, 6, 14);
    } else if (link.type === 'very-close' || link.type === 'close') {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = (-dy / dist) * 3.5;
      const ny = (dx / dist) * 3.5;
      ctx.lineWidth = 2.4;
      const offsets = link.type === 'very-close' ? [-1, 0, 1] : [-0.7, 0.7];
      offsets.forEach((m) => {
        ctx.beginPath();
        ctx.moveTo(a.x + nx * m, a.y - 6 + ny * m);
        ctx.lineTo(b.x + nx * m, b.y - 6 + ny * m);
        ctx.stroke();
      });
    } else if (link.type === 'distant') {
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 6);
      ctx.lineTo(b.x, b.y - 6);
      ctx.stroke();
    } else if (link.type === 'cutoff') {
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 6);
      ctx.lineTo(b.x, b.y - 6);
      ctx.stroke();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - 6;
      // Cute little wooden fence/barrier symbol in the middle
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx - 4, my - 6);
      ctx.lineTo(mx - 4, my + 6);
      ctx.moveTo(mx + 4, my - 6);
      ctx.lineTo(mx + 4, my + 6);
      ctx.stroke();
    } else {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 6);
      ctx.lineTo(b.x, b.y - 6);
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawCanvasZigzag(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amp: number,
  stepLen: number
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return;
  const nx = -dy / dist;
  const ny = dx / dist;
  const steps = Math.max(4, Math.floor(dist / stepLen));

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = i === 0 || i === steps ? 0 : i % 2 === 0 ? amp : -amp;
    const px = x1 + dx * t + nx * z;
    const py = y1 + dy * t + ny * z;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  phase: number,
  fruitColor?: string
) {
  const sway = Math.sin(phase * 1.4) * 2.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft shadow
  ctx.fillStyle = 'rgba(46, 77, 42, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 26, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#8C5E3C';
  drawRoundedRect(ctx, -8, -22, 16, 28, 5);
  ctx.fill();

  // Layered round Animal Crossing canopy
  ctx.translate(sway, 0);
  ctx.fillStyle = '#4B9E55';
  ctx.beginPath();
  ctx.arc(-16, -34, 21, 0, Math.PI * 2);
  ctx.arc(16, -34, 21, 0, Math.PI * 2);
  ctx.arc(0, -50, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#62B869';
  ctx.beginPath();
  ctx.arc(-12, -39, 16, 0, Math.PI * 2);
  ctx.arc(11, -39, 16, 0, Math.PI * 2);
  ctx.arc(0, -54, 19, 0, Math.PI * 2);
  ctx.fill();

  // Cute fruits
  if (fruitColor) {
    ctx.fillStyle = fruitColor;
    [
      [-13, -34],
      [13, -37],
      [0, -54],
    ].forEach(([fx, fy]) => {
      ctx.beginPath();
      ctx.arc(fx, fy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(fx - 1.5, fy - 1.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fruitColor;
    });
  }
  ctx.restore();
}

function drawFamilyCottage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lightsOn: boolean,
  caseData: CaseRecord
) {
  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(65, 52, 34, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 74, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute white picket fence snippets on left & right
  ctx.fillStyle = '#FFF7E8';
  ctx.strokeStyle = '#D7C4A3';
  ctx.lineWidth = 1.5;
  [-84, -70, 62, 76].forEach((fx) => {
    drawRoundedRect(ctx, fx, 0, 8, 22, 3);
    ctx.fill();
    ctx.stroke();
  });

  // Chimney
  ctx.fillStyle = '#B8725A';
  drawRoundedRect(ctx, 32, -74, 18, 32, 3);
  ctx.fill();

  // Cottage body
  ctx.fillStyle = '#FFF5DF';
  ctx.strokeStyle = '#9C7552';
  ctx.lineWidth = 2.6;
  drawRoundedRect(ctx, -56, -24, 112, 50, 10);
  ctx.fill();
  ctx.stroke();

  // Cozy terracotta pitched roof
  ctx.fillStyle = '#E06D57';
  ctx.strokeStyle = '#9E4232';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-68, -20);
  ctx.lineTo(0, -76);
  ctx.lineTo(68, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Roof highlight stripe
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(-54, -22);
  ctx.lineTo(0, -68);
  ctx.lineTo(6, -68);
  ctx.lineTo(-42, -22);
  ctx.closePath();
  ctx.fill();

  // Round attic leaf window
  ctx.fillStyle = lightsOn ? '#FFE680' : '#A9DCF0';
  ctx.strokeStyle = '#8C5E3C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -40, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Arched wooden door
  ctx.fillStyle = '#A86E43';
  ctx.strokeStyle = '#6E4426';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 26);
  ctx.lineTo(-14, 0);
  ctx.arc(0, 0, 14, Math.PI, 0);
  ctx.lineTo(14, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Door knob
  ctx.fillStyle = '#F7C948';
  ctx.beginPath();
  ctx.arc(7, 12, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Side windows
  [-36, 22].forEach((wx) => {
    ctx.fillStyle = lightsOn ? '#FFE373' : '#B5E4F4';
    ctx.strokeStyle = '#8C5E3C';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, wx, -8, 16, 16, 4);
    ctx.fill();
    ctx.stroke();
  });

  // Wooden nameplate sign
  const householdCount = caseData.people.filter((p) => p.livesInHousehold && !p.isDeceased).length;
  const label = `🏡 Family Home (${householdCount})`;
  ctx.font = '800 11.5px Inter, "Segoe UI", sans-serif';
  const tw = ctx.measureText(label).width + 20;
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = '#C9A87C';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -tw / 2, -104, tw, 24, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5B4028';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, -88);

  ctx.restore();
}

function drawEcoBuilding(
  ctx: CanvasRenderingContext2D,
  b: BuildingSpot,
  lightsOn: boolean,
  isSelected: boolean
) {
  const meta = ECO_CATEGORY_META[b.category];
  ctx.save();
  ctx.translate(b.x, b.y);

  // Selection ring
  if (isSelected) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 16, 56, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Stressful storm cloud aura if stressful system!
  if (b.relationSummary === 'stressful') {
    ctx.fillStyle = 'rgba(130, 96, 158, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 52, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.relationSummary === 'strong') {
    ctx.fillStyle = 'rgba(92, 198, 122, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 52, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(56, 50, 38, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 18, 46, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Building wall
  ctx.fillStyle = '#FFF9EE';
  ctx.strokeStyle = '#7E644C';
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, -36, -16, 72, 36, 8);
  ctx.fill();
  ctx.stroke();

  // Colored Roof
  ctx.fillStyle = meta.roofColor;
  ctx.strokeStyle = '#5A4434';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-44, -14);
  ctx.lineTo(-26, -42);
  ctx.lineTo(26, -42);
  ctx.lineTo(44, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Roof badge circle with category emoji
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, -28, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(meta.emoji, 0, -23);

  // Door & Windows
  ctx.fillStyle = '#8F603B';
  drawRoundedRect(ctx, -9, 1, 18, 19, 4);
  ctx.fill();

  ctx.fillStyle = lightsOn ? '#FFE680' : '#BBE6F5';
  drawRoundedRect(ctx, -28, -5, 13, 13, 3);
  ctx.fill();
  drawRoundedRect(ctx, 15, -5, 13, 13, 3);
  ctx.fill();

  // Building Name Signboard
  const shortName = b.name.length > 18 ? `${b.name.slice(0, 17)}…` : b.name;
  ctx.font = '800 11px Inter, "Segoe UI", sans-serif';
  const tw = ctx.measureText(shortName).width + 18;
  ctx.fillStyle = isSelected ? '#FEF3C7' : 'rgba(255, 253, 246, 0.95)';
  ctx.strokeStyle = meta.color;
  ctx.lineWidth = 1.8;
  drawRoundedRect(ctx, -tw / 2, -68, tw, 21, 10.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#433222';
  ctx.textAlign = 'center';
  ctx.fillText(shortName, 0, -54);

  ctx.restore();
}

function drawVillager(
  ctx: CanvasRenderingContext2D,
  v: VillagerAgent,
  person: Person,
  t: number,
  isSelected: boolean,
  isDragged: boolean
) {
  const isChild = person.age !== undefined && person.age <= 14;
  const isSenior = person.age !== undefined && person.age >= 65;
  const scale = isChild ? 0.86 : 1.0;

  const isWalking = v.state === 'walk' && (Math.abs(v.vx) > 1 || Math.abs(v.vy) > 1);
  const walkBob = isWalking ? Math.abs(Math.sin(v.walkPhase)) * 5 : Math.sin(t * 2.4 + v.homeX) * 1.3;
  const shakeX = v.shakeTimer > 0 ? Math.sin(t * 48) * 3.5 : 0;
  const liftY = v.bounceOffset + (isDragged ? 12 : 0) + (person.isDeceased ? 8 : 0);

  ctx.save();
  ctx.translate(v.x + shakeX, v.y);

  // Client golden aura ring on ground
  if (person.isClient) {
    ctx.strokeStyle = 'rgba(247, 191, 56, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 3, 24, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Selection ring
  if (isSelected) {
    ctx.fillStyle = 'rgba(88, 185, 112, 0.25)';
    ctx.strokeStyle = '#368F4D';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 3, 27, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = person.isDeceased ? 'rgba(255, 240, 180, 0.32)' : 'rgba(54, 46, 34, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 17 * scale, 7 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Character body transform
  ctx.save();
  ctx.translate(0, -walkBob - liftY);
  ctx.scale(scale, scale);
  if (person.isDeceased) {
    ctx.globalAlpha = 0.82;
  }

  const outline = '#4B392B';

  // Tail (squirrel / fox / cat)
  if (person.species === 'squirrel') {
    ctx.fillStyle = person.furColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-14 * v.facing, -14, 10, 14, -0.4 * v.facing, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Feet
  const leftFootY = isWalking ? Math.sin(v.walkPhase) * 3.5 : 0;
  const rightFootY = isWalking ? -Math.sin(v.walkPhase) * 3.5 : 0;
  ctx.fillStyle = person.species === 'duck' || person.species === 'penguin' ? '#F29A38' : person.furColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-6, -2 + leftFootY, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6, -2 + rightFootY, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Chibi Torso / Shirt
  ctx.fillStyle = person.shirtColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-12, -5);
  ctx.quadraticCurveTo(-14, -22, 0, -24);
  ctx.quadraticCurveTo(14, -22, 12, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shirt cute collar / cardigan detail
  ctx.fillStyle = '#FFF9EE';
  ctx.beginPath();
  ctx.moveTo(-5, -22);
  ctx.lineTo(0, -16);
  ctx.lineTo(5, -22);
  ctx.closePath();
  ctx.fill();

  // Swinging tiny arms
  const armSwing = isWalking ? Math.sin(v.walkPhase) * 4 : 0;
  ctx.fillStyle = person.furColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-14, -14 + armSwing, 4.5, 6.5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(14, -14 - armSwing, 4.5, 6.5, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ears (behind head)
  drawSpeciesEars(ctx, person, outline);

  // Big Chibi Head
  ctx.fillStyle = person.furColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.ellipse(0, -35, 19, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Species facial markings (muzzle, panda patches, duck beak, cheeks)
  drawSpeciesFaceDetails(ctx, person, outline);

  // Eyes & Mood Expression
  drawFaceExpression(ctx, v, isSenior);

  // Client floating Animal Crossing leaf badge above head
  if (person.isClient && !person.isDeceased) {
    const floatY = Math.sin(t * 3.2) * 2.5;
    ctx.save();
    ctx.translate(0, -61 + floatY);
    ctx.fillStyle = '#58B970';
    ctx.strokeStyle = '#2B6E3D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 5.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Classic tiny bite notch on AC leaf
    ctx.fillStyle = '#FFF9EC';
    ctx.beginPath();
    ctx.arc(4, 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Deceased peaceful golden halo
  if (person.isDeceased) {
    ctx.strokeStyle = '#F7D260';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -58, 11, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Active Emote Icon near head
  if (v.emote && v.emoteTimer > 0) {
    const emojiMap: Record<NonNullable<VillagerAgent['emote']>, string> = {
      heart: '❤️',
      note: '🎵',
      sparkle: '✨',
      lightning: '⚡',
      sweat: '💧',
      dots: '💬',
      gift: '🎁',
    };
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(emojiMap[v.emote], 22, -48 - Math.sin(t * 7) * 3);
  }

  ctx.restore(); // end body scale/bob

  // Name & Role Pill Tag under feet
  const label = person.isClient ? `★ ${person.name} (${person.role})` : `${person.name} (${person.role})`;
  ctx.font = '800 10.5px Inter, "Segoe UI", sans-serif';
  const tw = ctx.measureText(label).width + 14;
  ctx.fillStyle = person.isClient
    ? '#FFF2CC'
    : isSelected
      ? '#E3F8EC'
      : 'rgba(255, 253, 247, 0.92)';
  ctx.strokeStyle = person.isClient ? '#E0962D' : isSelected ? '#368F4D' : '#D5C3A5';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, -tw / 2, 9, tw, 19, 9.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#453424';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, 22);

  ctx.restore();
}

function drawSpeciesEars(ctx: CanvasRenderingContext2D, person: Person, outline: string) {
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;

  switch (person.species) {
    case 'rabbit':
      [-8, 8].forEach((ex, i) => {
        ctx.fillStyle = person.furColor;
        ctx.beginPath();
        ctx.ellipse(ex, -56, 5.5, 13, i === 0 ? -0.15 : 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F7B4C4';
        ctx.beginPath();
        ctx.ellipse(ex, -55, 2.8, 8.5, i === 0 ? -0.15 : 0.15, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    case 'cat':
    case 'fox':
      [-12, 12].forEach((ex, i) => {
        ctx.fillStyle = person.furColor;
        ctx.beginPath();
        ctx.moveTo(ex - 6, -44);
        ctx.lineTo(ex + (i === 0 ? -4 : 4), -60);
        ctx.lineTo(ex + 6, -45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = person.species === 'fox' ? '#FFF4E6' : '#F6B8C5';
        ctx.beginPath();
        ctx.moveTo(ex - 3, -46);
        ctx.lineTo(ex + (i === 0 ? -2 : 2), -55);
        ctx.lineTo(ex + 3, -46);
        ctx.closePath();
        ctx.fill();
      });
      break;
    case 'dog':
      [-17, 17].forEach((ex, i) => {
        ctx.fillStyle = '#B88350';
        ctx.beginPath();
        ctx.ellipse(ex, -36, 6.5, 11.5, i === 0 ? 0.25 : -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    case 'deer':
      // Cute antlers
      ctx.strokeStyle = '#7A5438';
      ctx.lineWidth = 2.4;
      [-9, 9].forEach((ax, i) => {
        const dir = i === 0 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(ax, -49);
        ctx.lineTo(ax + dir * 5, -61);
        ctx.moveTo(ax + dir * 2, -55);
        ctx.lineTo(ax + dir * 9, -57);
        ctx.stroke();
      });
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      [-14, 14].forEach((ex) => {
        ctx.fillStyle = person.furColor;
        ctx.beginPath();
        ctx.ellipse(ex, -46, 6, 4, ex < 0 ? 0.4 : -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    case 'duck':
      // Cute top feather tuft
      ctx.fillStyle = person.furColor;
      ctx.beginPath();
      ctx.ellipse(-2, -53, 4, 6, -0.3, 0, Math.PI * 2);
      ctx.ellipse(3, -52, 3.5, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'penguin':
      // No protruding ears
      break;
    case 'panda':
      [-13, 13].forEach((ex) => {
        ctx.fillStyle = '#3D3A37';
        ctx.beginPath();
        ctx.arc(ex, -49, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    default:
      // Bear / Squirrel round ears
      [-13, 13].forEach((ex) => {
        ctx.fillStyle = person.furColor;
        ctx.beginPath();
        ctx.arc(ex, -49, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F3D2B3';
        ctx.beginPath();
        ctx.arc(ex, -49, 3.4, 0, Math.PI * 2);
        ctx.fill();
      });
  }
}

function drawSpeciesFaceDetails(ctx: CanvasRenderingContext2D, person: Person, outline: string) {
  // Rosy cheeks
  ctx.fillStyle = 'rgba(245, 138, 146, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-11, -31, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(11, -31, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (person.species === 'panda') {
    ctx.fillStyle = '#3D3A37';
    ctx.beginPath();
    ctx.ellipse(-7, -36, 4.8, 4, -0.2, 0, Math.PI * 2);
    ctx.ellipse(7, -36, 4.8, 4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (person.species === 'penguin') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, -32, 13, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (person.species === 'duck' || person.species === 'penguin') {
    // Orange beak
    ctx.fillStyle = '#F29A38';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -30, 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Soft cream muzzle + tiny cute nose
    ctx.fillStyle = 'rgba(255, 249, 238, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, -29, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4B392B';
    ctx.beginPath();
    ctx.ellipse(0, -31, 2.8, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFaceExpression(
  ctx: CanvasRenderingContext2D,
  v: VillagerAgent,
  isSenior: boolean
) {
  ctx.strokeStyle = '#3A2B20';
  ctx.fillStyle = '#3A2B20';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  if (v.mood === 'happy' || v.mood === 'memorial') {
    // Happy curved smiling eyes (^ ^)
    [-6.8, 6.8].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, -35, 3.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    });
    // Happy smile
    ctx.beginPath();
    ctx.arc(0, -28.5, 3.5, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (v.mood === 'conflict') {
    // Furrowed eyebrows + tense eyes
    ctx.beginPath();
    ctx.moveTo(-10, -40);
    ctx.lineTo(-4, -37.5);
    ctx.moveTo(10, -40);
    ctx.lineTo(4, -37.5);
    ctx.stroke();

    [-6.8, 6.8].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, -35, 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Wavy frown
    ctx.beginPath();
    ctx.arc(0, -25, 3.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (v.mood === 'sad') {
    // Droopy eyes
    [-6.8, 6.8].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, -35, 2.3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.beginPath();
    ctx.moveTo(-10, -38.5);
    ctx.lineTo(-4.5, -40.5);
    ctx.moveTo(10, -38.5);
    ctx.lineTo(4.5, -40.5);
    ctx.stroke();
  } else {
    // Cute glossy eyes with blink
    if (v.isBlinking) {
      [-6.8, 6.8].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 2.8, -35.5);
        ctx.lineTo(ex + 2.8, -35.5);
        ctx.stroke();
      });
    } else {
      [-6.8, 6.8].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, -35.5, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 0.8, -36.5, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3A2B20';
      });
    }
    // Soft smile
    ctx.beginPath();
    ctx.arc(0, -28.5, 2.8, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // Cute round glasses for seniors!
  if (isSenior) {
    ctx.strokeStyle = '#7D6348';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-6.8, -35.5, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.8, -35.5, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.8, -35.5);
    ctx.lineTo(1.8, -35.5);
    ctx.stroke();
  }
}

function drawParticle(ctx: CanvasRenderingContext2D, pt: Particle) {
  const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
  ctx.save();
  ctx.globalAlpha = pt.kind === 'firefly' ? Math.sin((pt.life / pt.maxLife) * Math.PI) : alpha;
  ctx.translate(pt.x, pt.y);

  switch (pt.kind) {
    case 'heart':
      ctx.font = `${Math.round(14 * pt.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('❤️', 0, 0);
      break;
    case 'note':
      ctx.font = `${Math.round(14 * pt.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('🎵', 0, 0);
      break;
    case 'sparkle':
      ctx.font = `${Math.round(14 * pt.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('✨', 0, 0);
      break;
    case 'lightning':
      ctx.font = `${Math.round(16 * pt.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡', 0, 0);
      break;
    case 'sweat':
      ctx.font = `${Math.round(14 * pt.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('💧', 0, 0);
      break;
    case 'orb-good':
      ctx.fillStyle = '#4ADE80';
      ctx.shadowColor = '#22C55E';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5 * pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, 2 * pt.size, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'orb-stress':
      ctx.fillStyle = '#F87171';
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 * pt.size, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'smoke':
      ctx.fillStyle = 'rgba(255, 253, 245, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, 7 * pt.size, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'firefly':
      ctx.fillStyle = '#FFF08A';
      ctx.shadowColor = '#FDE047';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 11.5px Inter, "Segoe UI", sans-serif';
  const metrics = ctx.measureText(text);
  const w = Math.min(285, metrics.width + 24);
  const h = 28;
  const bx = Math.max(16, Math.min(WORLD_W - w - 16, x - w / 2));
  const by = Math.max(12, y - h);

  // Cozy cream Animal Crossing dialog bubble
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = '#C9B18A';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, bx, by, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Little triangle pointer
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(x - 5, by + h - 1);
  ctx.lineTo(x + 5, by + h - 1);
  ctx.lineTo(x, by + h + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4B392B';
  ctx.textAlign = 'center';
  ctx.fillText(text, bx + w / 2, by + 18);
  ctx.restore();
}
