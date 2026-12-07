import { CaseRecord } from '../types/case';
import { PRESET_CASES } from '../data/presets';

const LOCAL_STORAGE_KEY = 'maum-forest-en-cases-v1';

export async function loadSavedCases(): Promise<CaseRecord[]> {
  try {
    if (window.electronAPI?.loadCases) {
      const data = await window.electronAPI.loadCases();
      if (Array.isArray(data) && data.length > 0) {
        return data as CaseRecord[];
      }
    }
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as CaseRecord[];
      }
    }
  } catch (err) {
    console.error('Failed to load saved cases:', err);
  }
  return structuredClone(PRESET_CASES);
}

export async function persistCases(cases: CaseRecord[]): Promise<void> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // ignore storage quota errors
  }
  try {
    if (window.electronAPI?.saveCases) {
      await window.electronAPI.saveCases(cases);
    }
  } catch (err) {
    console.error('Failed to save cases via Electron IPC:', err);
  }
}

export async function exportCaseJson(caseRecord: CaseRecord): Promise<boolean> {
  const jsonText = JSON.stringify(caseRecord, null, 2);
  const safeName = caseRecord.title.replace(/[\\/:*?"<>|]/g, '_');

  if (window.electronAPI?.exportCaseFile) {
    const res = await window.electronAPI.exportCaseFile(safeName, jsonText);
    return Boolean(res.ok);
  }

  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.maum.json`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function importCaseJson(): Promise<CaseRecord | null> {
  if (window.electronAPI?.importCaseFile) {
    const res = await window.electronAPI.importCaseFile();
    if (!res.ok || !res.content) return null;
    return parseImportedCase(res.content);
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.maum.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        resolve(parseImportedCase(String(reader.result || '')));
      };
      reader.readAsText(file, 'utf-8');
    };
    input.click();
  });
}

function parseImportedCase(raw: string): CaseRecord | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.people)) return null;
    return {
      ...parsed,
      id: `case-${Date.now()}`,
      updatedAt: new Date().toISOString().slice(0, 10),
    } as CaseRecord;
  } catch {
    return null;
  }
}

export async function saveDataUrlPng(suggestedName: string, dataUrl: string): Promise<boolean> {
  const safeName = suggestedName.replace(/[\\/:*?"<>|]/g, '_');
  if (window.electronAPI?.saveImagePng) {
    const res = await window.electronAPI.saveImagePng(safeName, dataUrl);
    return Boolean(res.ok);
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${safeName}.png`;
  a.click();
  return true;
}

export async function saveHtmlExport(suggestedName: string, htmlText: string): Promise<boolean> {
  const safeName = suggestedName.replace(/[\\/:*?"<>|]/g, '_');
  if (window.electronAPI?.saveHtmlFile) {
    const res = await window.electronAPI.saveHtmlFile(safeName, htmlText);
    return Boolean(res.ok);
  }
  const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.html`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function saveBlobExport(
  suggestedName: string,
  ext: string,
  blob: Blob,
  filterName: string
): Promise<boolean> {
  const safeName = suggestedName.replace(/[\\/:*?"<>|]/g, '_');
  const cleanExt = ext.replace(/^\./, '');
  if (window.electronAPI?.saveBinaryFile) {
    const b64 = await blobToBase64(blob);
    const res = await window.electronAPI.saveBinaryFile(safeName, cleanExt, b64, filterName);
    return Boolean(res.ok);
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.${cleanExt}`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function svgElementToPngDataUrl(svgEl: SVGSVGElement, width = 1600, height = 1040): Promise<string> {
  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFDF8';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
