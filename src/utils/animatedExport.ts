import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { AppViewMode, CaseRecord, FamilyLink, Person } from '../types/case';
import { ANIMAL_SPECIES_META, EMOTIONAL_RELATION_META } from './constants';
import { buildCasePortraitsMap } from '../village/portraitRenderer';
import { getPairDialogue } from '../village/dialogues';
import { VIEWER_HTML_TEMPLATE } from '../generated/viewerTemplate';

const GENO_W = 960;
const GENO_H = 620;
const NODE_R = 26;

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

function quadPoint(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  ex: number,
  ey: number,
  u: number
) {
  const inv = 1 - u;
  return {
    x: inv * inv * sx + 2 * inv * u * cx + u * u * ex,
    y: inv * inv * sy + 2 * inv * u * cy + u * u * ey,
  };
}

function getCurvedGeometry(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  curveOffset: number,
  parallelOffset: number
) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;

  const sx = p1.x + nx * parallelOffset;
  const sy = p1.y + ny * parallelOffset;
  const ex = p2.x + nx * parallelOffset;
  const ey = p2.y + ny * parallelOffset;
  const cx = (sx + ex) / 2 + nx * curveOffset;
  const cy = (sy + ey) / 2 + ny * curveOffset;

  return {
    sx,
    sy,
    cx,
    cy,
    ex,
    ey,
    mid: quadPoint(sx, sy, cx, cy, ex, ey, 0.5),
    angle: Math.atan2(dy, dx),
  };
}

function drawCurvedLine(
  ctx: CanvasRenderingContext2D,
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  curveOffset: number,
  parallelOffset: number
) {
  const g = getCurvedGeometry(p1, p2, curveOffset, parallelOffset);
  ctx.beginPath();
  ctx.moveTo(g.sx, g.sy);
  ctx.quadraticCurveTo(g.cx, g.cy, g.ex, g.ey);
  ctx.stroke();
  return g;
}

function drawAnimatedZigzag(
  ctx: CanvasRenderingContext2D,
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  curveOffset: number,
  t: number
) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const steps = Math.max(6, Math.floor(dist / 13));

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const arch = 4 * u * (1 - u) * curveOffset;
    const baseX = p1.x + dx * u + nx * arch;
    const baseY = p1.y + dy * u + ny * arch;
    const crackle = 1 + Math.sin(t * 14 + i * 1.4) * 0.25;
    const zig = i === 0 || i === steps ? 0 : (i % 2 === 0 ? 6.5 : -6.5) * crackle;
    const px = baseX + nx * zig;
    const py = baseY + ny * zig;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

export interface AnimatedGenogramOpts {
  show3DPortraits?: boolean;
  showEmotionalLines?: boolean;
  dialoguePairs?: Array<{
    srcId: string;
    tgtId: string;
    speakerLine: string;
    listenerLine: string;
    color: string;
  }>;
}

/**
 * Render one frame of the living Animated Genogram onto any 2D Canvas (960x620 logical space).
 * Used for GIF export, WebM video export, and matches the interactive HTML viewer!
 */
export function renderAnimatedGenogramFrame(
  ctx: CanvasRenderingContext2D,
  caseData: CaseRecord,
  portraitImages: Map<string, HTMLImageElement>,
  t: number,
  opts: AnimatedGenogramOpts = {}
): void {
  const show3D = opts.show3DPortraits ?? true;
  const showEmotional = opts.showEmotionalLines ?? true;

  // 1. Cream dot-grid background
  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(0, 0, GENO_W, GENO_H);

  ctx.fillStyle = '#E4D8C4';
  for (let gx = 16; gx < GENO_W; gx += 24) {
    for (let gy = 16; gy < GENO_H; gy += 24) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Header metadata
  ctx.font = '800 16px Inter, "Segoe UI", sans-serif';
  ctx.fillStyle = '#4A3B2C';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Genogram · ${caseData.title}`, 24, 30);

  ctx.font = '600 11px Inter, "Segoe UI", sans-serif';
  ctx.fillStyle = '#8C7A66';
  ctx.fillText(
    `Case #: ${caseData.caseNumber} | Worker: ${caseData.workerName} | Updated: ${caseData.updatedAt}`,
    24,
    48
  );

  const peopleMap = new Map<string, Person>();
  caseData.people.forEach((p) => peopleMap.set(p.id, p));

  // Precompute emotional mood flags per person for living reactions
  const hasConflictMap = new Set<string>();
  const hasCloseMap = new Set<string>();
  caseData.emotionalLinks.forEach((l) => {
    if (l.type === 'conflict') {
      hasConflictMap.add(l.sourceId);
      hasConflictMap.add(l.targetId);
    }
    if (l.type === 'very-close' || l.type === 'close') {
      hasCloseMap.add(l.sourceId);
      hasCloseMap.add(l.targetId);
    }
  });

  // 3. Household dotted enclosure (marching dashed outline)
  const householdMembers = caseData.people.filter((p) => p.livesInHousehold);
  if (householdMembers.length > 0) {
    const pad = 56;
    const minX = Math.min(...householdMembers.map((m) => m.x)) - pad;
    const maxX = Math.max(...householdMembers.map((m) => m.x)) + pad;
    const minY = Math.min(...householdMembers.map((m) => m.y)) - pad;
    const maxY = Math.max(...householdMembers.map((m) => m.y)) + pad + 16;
    const w = maxX - minX;
    const h = maxY - minY;
    const r = Math.min(36, w / 4, h / 4);

    ctx.save();
    drawRoundedRect(ctx, minX, minY, w, h, r);
    ctx.fillStyle = 'rgba(184, 232, 196, 0.17)';
    ctx.fill();
    ctx.strokeStyle = '#58A86C';
    ctx.lineWidth = 2.3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 14;
    ctx.stroke();
    ctx.setLineDash([]);

    // Household pill
    const pillX = Math.min(...householdMembers.map((m) => m.x)) - 44;
    const pillY = Math.min(...householdMembers.map((m) => m.y)) - 64;
    drawRoundedRect(ctx, pillX, pillY, 84, 22, 11);
    ctx.fillStyle = '#58A86C';
    ctx.fill();
    ctx.font = '700 10.5px Inter, "Segoe UI", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Household', pillX + 42, pillY + 11.5);
    ctx.restore();
  }

  // 4. Structural Partner Links
  const partnerLinks = caseData.familyLinks.filter((l) => l.type === 'partner');
  const partnerLinkMap = new Map<string, FamilyLink>();
  partnerLinks.forEach((l) => partnerLinkMap.set(l.id, l));

  partnerLinks.forEach((link) => {
    const a = peopleMap.get(link.fromId);
    const b = peopleMap.get(link.toId);
    if (!a || !b) return;
    const dropY = Math.max(a.y, b.y) + NODE_R + 20;
    const midX = (a.x + b.x) / 2;
    const status = link.partnerStatus || 'married';

    ctx.save();
    ctx.strokeStyle = '#4A3B2C';
    ctx.lineWidth = 2.2;
    if (status === 'cohabiting') ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + NODE_R);
    ctx.lineTo(a.x, dropY);
    ctx.lineTo(b.x, dropY);
    ctx.lineTo(b.x, b.y + NODE_R);
    ctx.stroke();
    ctx.setLineDash([]);

    if (status === 'separated' || status === 'divorced') {
      ctx.strokeStyle = '#D44D44';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(midX - 6, dropY + 9);
      ctx.lineTo(midX + 4, dropY - 9);
      if (status === 'divorced') {
        ctx.moveTo(midX + 2, dropY + 9);
        ctx.lineTo(midX + 12, dropY - 9);
      }
      ctx.stroke();
    }

    if (link.yearLabel) {
      ctx.font = '700 10.5px Inter, "Segoe UI", sans-serif';
      ctx.fillStyle = '#7D6B59';
      ctx.textAlign = 'center';
      ctx.fillText(link.yearLabel, midX, dropY - 11);
    }
    ctx.restore();
  });

  // 5. Structural Parent-Child Links
  caseData.familyLinks
    .filter((l) => l.type === 'parent-child')
    .forEach((link) => {
      const child = peopleMap.get(link.toId);
      if (!child) return;

      let origin: { x: number; y: number } | null = null;
      const pLink = partnerLinkMap.get(link.fromId);
      if (pLink) {
        const a = peopleMap.get(pLink.fromId);
        const b = peopleMap.get(pLink.toId);
        if (a && b) origin = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + NODE_R + 20 };
      } else {
        const single = peopleMap.get(link.fromId);
        if (single) origin = { x: single.x, y: single.y + NODE_R };
      }
      if (!origin) return;

      const childTopY = child.y - NODE_R;
      const midY = (origin.y + childTopY) / 2;

      ctx.save();
      ctx.strokeStyle = '#574738';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(origin.x, midY);
      ctx.lineTo(child.x, midY);
      ctx.lineTo(child.x, childTopY);
      ctx.stroke();
      ctx.restore();
    });

  // 6. Animated Emotional Relationship Lines
  if (showEmotional) {
    caseData.emotionalLinks.forEach((link, idx) => {
      const src = peopleMap.get(link.sourceId);
      const tgt = peopleMap.get(link.targetId);
      if (!src || !tgt) return;

      const meta = EMOTIONAL_RELATION_META[link.type];
      const curveOffset = (idx % 2 === 0 ? 1 : -1) * 34;

      ctx.save();
      ctx.strokeStyle = meta.color;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      let mid = { x: (src.x + tgt.x) / 2, y: (src.y + tgt.y) / 2 };

      if (link.type === 'conflict') {
        ctx.lineWidth = 2.4;
        drawAnimatedZigzag(ctx, src, tgt, curveOffset, t + idx);
        const base = getCurvedGeometry(src, tgt, curveOffset, 0);
        mid = base.mid;

        // Animated spark pulse at midpoint
        const sparkAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 7 + idx));
        ctx.globalAlpha = sparkAlpha;
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', mid.x, mid.y + Math.sin(t * 10) * 3);
        ctx.globalAlpha = 1;
      } else if (link.type === 'very-close' || link.type === 'close') {
        const offs = link.type === 'very-close' ? [-4.5, 0, 4.5] : [-3, 3];
        ctx.lineWidth = 1.95;
        let geom: ReturnType<typeof drawCurvedLine> | null = null;
        offs.forEach((o) => {
          const g = drawCurvedLine(ctx, src, tgt, curveOffset, o);
          if (o === 0 || !geom) geom = g;
        });
        if (geom) {
          const g = geom as ReturnType<typeof drawCurvedLine>;
          mid = g.mid;
          // Gliding glowing energy beads along the curve!
          const count = link.type === 'very-close' ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const u = ((t * 0.42 + idx * 0.23 + k * 0.5) % 1 + 1) % 1;
            const pt = quadPoint(g.sx, g.sy, g.cx, g.cy, g.ex, g.ey, u);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4.4, 0, Math.PI * 2);
            ctx.fillStyle = '#34D378';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          // Subtle floating heart near midpoint
          const hy = mid.y - 24 - Math.abs(Math.sin(t * 3 + idx)) * 6;
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(link.type === 'very-close' ? '❤️' : '💚', mid.x, hy);
        }
      } else if (link.type === 'normal') {
        ctx.lineWidth = 2;
        mid = drawCurvedLine(ctx, src, tgt, curveOffset, 0).mid;
      } else if (link.type === 'distant') {
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -t * 10;
        mid = drawCurvedLine(ctx, src, tgt, curveOffset, 0).mid;
        ctx.setLineDash([]);
      } else if (link.type === 'cutoff') {
        ctx.lineWidth = 2.2;
        const g = drawCurvedLine(ctx, src, tgt, curveOffset, 0);
        mid = g.mid;
        ctx.save();
        ctx.translate(g.mid.x, g.mid.y);
        ctx.rotate(g.angle);
        ctx.fillStyle = '#FFFDF8';
        ctx.fillRect(-7, -9, 14, 18);
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-6, -9);
        ctx.lineTo(-6, 9);
        ctx.moveTo(6, -9);
        ctx.lineTo(6, 9);
        ctx.stroke();
        ctx.restore();
      }

      // Label pill
      if (link.label) {
        const pillW = Math.max(60, link.label.length * 5.8 + 18);
        drawRoundedRect(ctx, mid.x - pillW / 2, mid.y - 21, pillW, 18, 9);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.font = '700 9.5px Inter, "Segoe UI", sans-serif';
        ctx.fillStyle = meta.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(link.label, mid.x, mid.y - 11.8);
      }
      ctx.restore();
    });
  }

  // 7. Person Nodes + Animated 3D Character Medallions
  caseData.people.forEach((person, pIdx) => {
    const strokeColor = person.isClient ? '#D96B27' : '#4A3B2C';

    ctx.save();
    ctx.translate(person.x, person.y);

    // Pulsing CT halo
    if (person.isClient) {
      const pulse = 1 + Math.sin(t * 3.5) * 0.08;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.arc(0, 0, NODE_R + 9, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 158, 11, ${0.35 + Math.sin(t * 3.5) * 0.25})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // Standard Geometric Symbol
    ctx.fillStyle = person.isDeceased ? '#F3EFE8' : '#FFFFFF';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = person.isClient ? 2.8 : 2.3;

    if (person.gender === 'male') {
      drawRoundedRect(ctx, -NODE_R, -NODE_R, NODE_R * 2, NODE_R * 2, 4);
      ctx.fill();
      ctx.stroke();
      if (person.isClient) {
        drawRoundedRect(ctx, -NODE_R + 5, -NODE_R + 5, (NODE_R - 5) * 2, (NODE_R - 5) * 2, 2);
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    } else if (person.gender === 'female') {
      ctx.beginPath();
      ctx.arc(0, 0, NODE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (person.isClient) {
        ctx.beginPath();
        ctx.arc(0, 0, NODE_R - 5, 0, Math.PI * 2);
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -NODE_R - 2);
      ctx.lineTo(NODE_R + 2, 0);
      ctx.lineTo(0, NODE_R + 2);
      ctx.lineTo(-NODE_R - 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (person.isClient) {
        ctx.beginPath();
        ctx.moveTo(0, -NODE_R + 4);
        ctx.lineTo(NODE_R - 4, 0);
        ctx.lineTo(0, NODE_R - 4);
        ctx.lineTo(-NODE_R + 4, 0);
        ctx.closePath();
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Deceased X mark
    if (person.isDeceased) {
      ctx.strokeStyle = 'rgba(122, 110, 101, 0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-17, -17);
      ctx.lineTo(17, 17);
      ctx.moveTo(17, -17);
      ctx.lineTo(-17, 17);
      ctx.stroke();
    }

    // Age inside symbol
    if (person.age !== undefined) {
      ctx.font = '800 13.5px Inter, "Segoe UI", sans-serif';
      ctx.fillStyle = person.isDeceased ? '#7A6E65' : '#3E3024';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(person.age), 0, 1);
    }

    // CT pill badge
    if (person.isClient) {
      drawRoundedRect(ctx, -32, -32, 26, 16, 8);
      ctx.fillStyle = '#E07A2F';
      ctx.fill();
      ctx.font = '800 9.5px Inter, "Segoe UI", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CT', -19, -23.5);
    }

    // Animated 3D Character Portrait Medallion!
    if (show3D) {
      const isConflict = hasConflictMap.has(person.id) && !hasCloseMap.has(person.id);
      const bobY = person.isDeceased
        ? Math.sin(t * 2.2 + pIdx) * 4.2
        : -Math.abs(Math.sin(t * 3.14 + pIdx * 0.9)) * 4.6;
      const shakeX = isConflict ? Math.sin(t * 22 + pIdx) * 1.8 : 0;
      const tilt = Math.sin(t * 3.14 + pIdx * 0.9) * 0.08;

      ctx.save();
      ctx.translate(25 + shakeX, -23 + bobY);
      ctx.rotate(tilt);

      // Medallion circle
      ctx.beginPath();
      ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF7';
      ctx.fill();
      ctx.strokeStyle = person.isClient ? '#E07A2F' : person.isDeceased ? '#E5C454' : '#58B970';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      const img = portraitImages.get(person.id);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, -18, -18, 36, 36);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fillStyle = person.furColor;
        ctx.fill();
        ctx.font = '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ANIMAL_SPECIES_META[person.species].emoji, 0, 1);
      }
      ctx.restore();
    }

    // Name & Role caption
    ctx.font = '800 12.5px Inter, "Segoe UI", sans-serif';
    ctx.fillStyle = '#3E3024';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(person.name, 0, NODE_R + 16);

    ctx.font = '600 10.5px Inter, "Segoe UI", sans-serif';
    ctx.fillStyle = '#7D6B59';
    const roleText = `${person.role}${person.isDeceased && person.deathYear ? ` (d. ${person.deathYear})` : ''}`;
    ctx.fillText(roleText, 0, NODE_R + 30);

    ctx.restore();
  });

  // 7.5 Cycling Relationship Speech Bubbles (makes family dynamics instantly readable in GIF & Video!)
  const pairs = opts.dialoguePairs;
  if (pairs && pairs.length > 0) {
    const slotDuration = 2.6;
    const slotIdx = Math.floor(t / slotDuration) % pairs.length;
    const active = pairs[slotIdx];
    const src = peopleMap.get(active.srcId);
    const tgt = peopleMap.get(active.tgtId);
    if (src && tgt) {
      const sameRow = Math.abs(src.y - tgt.y) < 35;
      const drawBubble = (x: number, y: number, text: string, color: string) => {
        const display = text.length > 44 ? `${text.slice(0, 43)}…` : text;
        const bw = Math.min(285, Math.max(120, display.length * 5.7 + 24));
        const bx = Math.max(bw / 2 + 16, Math.min(GENO_W - bw / 2 - 16, x));
        const by = Math.max(68, y);

        ctx.save();
        drawRoundedRect(ctx, bx - bw / 2, by - 22, bw, 24, 12);
        ctx.fillStyle = 'rgba(255, 253, 247, 0.97)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.7;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(bx - 5, by + 2);
        ctx.lineTo(bx, by + 8);
        ctx.lineTo(bx + 5, by + 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 253, 247, 0.97)';
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 10px Inter, "Segoe UI", sans-serif';
        ctx.fillStyle = '#3E2F20';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(display, bx, by - 9.5);
        ctx.restore();
      };

      drawBubble(src.x, src.y - (sameRow ? 62 : 52), active.speakerLine, active.color);
      drawBubble(tgt.x, tgt.y - (sameRow ? 46 : 52), active.listenerLine, active.color);
    }
  }

  // 8. Built-in Standard Legend (bottom-right)
  ctx.save();
  ctx.translate(684, 494);
  drawRoundedRect(ctx, 0, 0, 260, 112, 12);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.95)';
  ctx.fill();
  ctx.strokeStyle = '#E2D3B8';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.font = '800 10.5px Inter, "Segoe UI", sans-serif';
  ctx.fillStyle = '#5C4936';
  ctx.textAlign = 'left';
  ctx.fillText('Genogram Legend', 12, 19);

  ctx.font = '600 9.5px Inter, "Segoe UI", sans-serif';
  ctx.fillStyle = '#6D5C4B';
  // Male
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#4A3B2C';
  ctx.lineWidth = 1.5;
  ctx.fillRect(12, 28, 11, 11);
  ctx.strokeRect(12, 28, 11, 11);
  ctx.fillStyle = '#6D5C4B';
  ctx.fillText('Male', 28, 37);
  // Female
  ctx.beginPath();
  ctx.arc(72, 33.5, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#6D5C4B';
  ctx.fillText('Female', 83, 37);
  // CT
  ctx.strokeStyle = '#D96B27';
  ctx.beginPath();
  ctx.arc(136, 33.5, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(136, 33.5, 3.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillText('Client (CT)', 147, 37);

  // Close
  ctx.strokeStyle = '#34B368';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(12, 56);
  ctx.lineTo(36, 56);
  ctx.moveTo(12, 60);
  ctx.lineTo(36, 60);
  ctx.stroke();
  ctx.fillText('Close (Double)', 42, 61);

  // Conflict
  ctx.strokeStyle = '#E04F45';
  ctx.beginPath();
  ctx.moveTo(130, 58);
  ctx.lineTo(134, 54);
  ctx.lineTo(138, 62);
  ctx.lineTo(142, 54);
  ctx.lineTo(146, 62);
  ctx.lineTo(150, 58);
  ctx.stroke();
  ctx.fillText('Conflict', 156, 61);

  // Distant
  ctx.strokeStyle = '#8D847A';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(12, 79);
  ctx.lineTo(36, 79);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillText('Distant', 42, 82);

  // Cutoff
  ctx.strokeStyle = '#6C4B4B';
  ctx.beginPath();
  ctx.moveTo(130, 79);
  ctx.lineTo(137, 79);
  ctx.moveTo(137, 74);
  ctx.lineTo(137, 84);
  ctx.moveTo(143, 74);
  ctx.lineTo(143, 84);
  ctx.moveTo(143, 79);
  ctx.lineTo(150, 79);
  ctx.stroke();
  ctx.fillText('Cutoff', 156, 82);

  // Household
  drawRoundedRect(ctx, 12, 92, 24, 10, 4);
  ctx.fillStyle = 'rgba(184, 232, 196, 0.25)';
  ctx.fill();
  ctx.strokeStyle = '#58A86C';
  ctx.setLineDash([3, 2]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#6D5C4B';
  ctx.fillText('Household', 42, 100);
  ctx.fillText('✕ Deceased  / Sep.  // Div.', 112, 100);
  ctx.restore();
}

async function loadPortraitImages(people: Person[]): Promise<Map<string, HTMLImageElement>> {
  const urls = buildCasePortraitsMap(people);
  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    Object.entries(urls).map(
      ([id, url]) =>
        new Promise<void>((resolve) => {
          if (!url) {
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => {
            map.set(id, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );
  return map;
}

function buildExportDialoguePairs(caseData: CaseRecord) {
  const pMap = new Map(caseData.people.map((p) => [p.id, p]));
  const out: NonNullable<AnimatedGenogramOpts['dialoguePairs']> = [];
  for (const link of caseData.emotionalLinks) {
    const src = pMap.get(link.sourceId);
    const tgt = pMap.get(link.targetId);
    if (!src || !tgt) continue;
    const ex = getPairDialogue(src, tgt, link);
    out.push({
      srcId: src.id,
      tgtId: tgt.id,
      speakerLine: ex.speakerLine,
      listenerLine: ex.listenerLine,
      color: EMOTIONAL_RELATION_META[link.type].color,
    });
  }
  return out;
}

/**
 * 1. Export Animated Genogram as a seamless looping GIF (.gif)
 * Works in PowerPoint, HWP, KakaoTalk, Notion, Blogs!
 */
export async function exportAnimatedGenogramGif(
  caseData: CaseRecord,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  onProgress?.(5);
  const portraits = await loadPortraitImages(caseData.people);
  const dialoguePairs = buildExportDialoguePairs(caseData);

  const scale = 0.8; // Crisp 768 x 496 GIF (fast & ideal size for PPT/KakaoTalk!)
  const width = Math.round(GENO_W * scale);
  const height = Math.round(GENO_H * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const totalFrames = 36;
  const durationSec = 5.2; // Shows 2 distinct relationship conversations cleanly in the loop!
  const delayMs = Math.round((durationSec / totalFrames) * 1000);
  const gif = GIFEncoder();
  let sharedPalette: number[][] | null = null;

  for (let i = 0; i < totalFrames; i++) {
    const t = (i / totalFrames) * durationSec;
    ctx.save();
    ctx.scale(scale, scale);
    renderAnimatedGenogramFrame(ctx, caseData, portraits, t, {
      show3DPortraits: true,
      showEmotionalLines: true,
      dialoguePairs,
    });
    ctx.restore();

    const imgData = ctx.getImageData(0, 0, width, height);
    if (!sharedPalette) {
      sharedPalette = quantize(imgData.data, 192);
    }
    const index = applyPalette(imgData.data, sharedPalette);
    gif.writeFrame(index, width, height, {
      palette: i === 0 ? sharedPalette : undefined,
      delay: delayMs,
      repeat: 0,
    });
    onProgress?.(10 + Math.round(((i + 1) / totalFrames) * 88));
    await new Promise((r) => setTimeout(r, 0));
  }

  gif.finish();
  onProgress?.(100);
  return new Blob([gif.bytes().slice()], { type: 'image/gif' });
}

/**
 * 2. Export Live 3D Village Canvas as a seamless Animated GIF (.gif)
 */
export async function exportLiveCanvasGif(
  sourceCanvas: HTMLCanvasElement,
  onProgress?: (pct: number) => void,
  durationSec = 3.0
): Promise<Blob> {
  const outW = 680;
  const outH = Math.round((sourceCanvas.height / Math.max(1, sourceCanvas.width)) * outW) || 425;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = outW;
  tmpCanvas.height = outH;
  const ctx = tmpCanvas.getContext('2d', { willReadFrequently: true })!;

  const fps = 10;
  const totalFrames = Math.round(durationSec * fps);
  const delayMs = Math.round(1000 / fps);
  const gif = GIFEncoder();
  let sharedPalette: number[][] | null = null;

  for (let i = 0; i < totalFrames; i++) {
    ctx.drawImage(sourceCanvas, 0, 0, outW, outH);
    const imgData = ctx.getImageData(0, 0, outW, outH);
    if (!sharedPalette) {
      sharedPalette = quantize(imgData.data, 192);
    }
    const index = applyPalette(imgData.data, sharedPalette);
    gif.writeFrame(index, outW, outH, {
      palette: i === 0 ? sharedPalette : undefined,
      delay: delayMs,
      repeat: 0,
    });
    onProgress?.(Math.round(((i + 1) / totalFrames) * 98));
    await new Promise((r) => setTimeout(r, delayMs));
  }

  gif.finish();
  onProgress?.(100);
  return new Blob([gif.bytes().slice()], { type: 'image/gif' });
}

/**
 * 3. Export Animated Genogram as HD 30fps Video (.webm)
 */
export async function exportAnimatedGenogramWebm(
  caseData: CaseRecord,
  onProgress?: (pct: number) => void,
  durationSec = 6
): Promise<Blob> {
  onProgress?.(4);
  const portraits = await loadPortraitImages(caseData.people);
  const dialoguePairs = buildExportDialoguePairs(caseData);

  const scale = 1.3333; // 1280 x 826 crisp HD
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(GENO_W * scale);
  canvas.height = Math.round(GENO_H * scale);
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = (err) => reject(err);
    recorder.onstop = () => {
      onProgress?.(100);
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };

    recorder.start(120);
    const startMs = performance.now();
    const totalMs = durationSec * 1000;

    const tick = (now: number) => {
      const elapsedMs = now - startMs;
      const t = elapsedMs / 1000;

      ctx.save();
      ctx.scale(scale, scale);
      renderAnimatedGenogramFrame(ctx, caseData, portraits, t, {
        show3DPortraits: true,
        showEmotionalLines: true,
        dialoguePairs,
      });
      ctx.restore();

      onProgress?.(Math.min(98, 5 + Math.round((elapsedMs / totalMs) * 93)));

      if (elapsedMs < totalMs) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(tick);
  });
}

/**
 * 4. Record Live 3D Village Canvas directly to HD Video (.webm)
 */
export async function exportLiveCanvasWebm(
  sourceCanvas: HTMLCanvasElement,
  onProgress?: (pct: number) => void,
  durationSec = 6
): Promise<Blob> {
  const stream = sourceCanvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = (err) => reject(err);
    recorder.onstop = () => {
      onProgress?.(100);
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };

    recorder.start(150);
    const startMs = performance.now();
    const totalMs = durationSec * 1000;

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      onProgress?.(Math.min(98, Math.round((elapsed / totalMs) * 98)));
      if (elapsed >= totalMs) {
        window.clearInterval(interval);
        recorder.stop();
      }
    }, 100);
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\/script/gi, '<\\/script');
}

/**
 * 5. Build a 100% offline, standalone Interactive HTML file running the EXACT SAME
 * React + Three.js 3D paper-clay village, GenogramCanvas, EcomapCanvas, simulation,
 * and role-specific dialogue code as the desktop app!
 */
export function buildInteractiveAnimatedHtml(
  caseData: CaseRecord,
  initialView: AppViewMode = 'genogram'
): string {
  const title = escapeHtml(`🌿 Maum Forest · ${caseData.title}`);
  const payloadJson = safeJsonForScript({ caseData, initialView });
  return VIEWER_HTML_TEMPLATE
    .replace('__MAUM_EXPORT_TITLE__', () => title)
    .replace('/*__MAUM_PAYLOAD_JSON__*/null', () => payloadJson);
}
