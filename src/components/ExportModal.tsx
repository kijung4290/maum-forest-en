import React, { useState } from 'react';
import { AppViewMode, CaseRecord } from '../types/case';
import {
  buildInteractiveAnimatedHtml,
  exportAnimatedGenogramGif,
  exportAnimatedGenogramWebm,
  exportLiveCanvasGif,
  exportLiveCanvasWebm,
} from '../utils/animatedExport';
import { saveBlobExport, saveHtmlExport } from '../utils/storage';
import { soundEngine } from '../utils/sound';
import { Film, Globe, ImagePlay, Loader2, Sparkles, X } from 'lucide-react';

interface ExportModalProps {
  caseData: CaseRecord;
  viewMode: AppViewMode;
  villageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  caseData,
  viewMode,
  villageCanvasRef,
  onClose,
  onToast,
}) => {
  const [target, setTarget] = useState<'genogram' | 'village'>(
    viewMode === 'village' ? 'village' : 'genogram'
  );
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const canRecordVillage = Boolean(villageCanvasRef.current) && viewMode === 'village';

  const handleExportHtml = async () => {
    try {
      setBusyLabel('Building standalone 3D interactive HTML...');
      setProgress(35);
      await new Promise((r) => setTimeout(r, 30));
      const html = buildInteractiveAnimatedHtml(caseData, target);
      setProgress(85);
      const ok = await saveHtmlExport(`${caseData.title}_Interactive`, html);
      if (ok) {
        soundEngine.playHeart();
        onToast('Saved standalone 3D interactive HTML file!');
        onClose();
      }
    } catch (err) {
      console.error(err);
      onToast('Failed to export HTML file.');
    } finally {
      setBusyLabel(null);
      setProgress(0);
    }
  };

  const handleExportGif = async () => {
    try {
      setBusyLabel(
        target === 'village'
          ? 'Recording 3D Clay Village animated GIF...'
          : 'Rendering animated Genogram GIF...'
      );
      setProgress(2);

      let blob: Blob;
      if (target === 'village' && villageCanvasRef.current && viewMode === 'village') {
        blob = await exportLiveCanvasGif(villageCanvasRef.current, setProgress, 3.2);
      } else {
        blob = await exportAnimatedGenogramGif(caseData, setProgress);
      }

      const suffix = target === 'village' && canRecordVillage ? '3DVillage_Animated' : 'Genogram_Animated';
      const ok = await saveBlobExport(`${caseData.title}_${suffix}`, 'gif', blob, 'Animated GIF Image');
      if (ok) {
        soundEngine.playHeart();
        onToast('Saved looping GIF! Ready to drop into slides or chats.');
        onClose();
      }
    } catch (err) {
      console.error(err);
      onToast('Failed to generate GIF.');
    } finally {
      setBusyLabel(null);
      setProgress(0);
    }
  };

  const handleExportWebm = async () => {
    try {
      setBusyLabel(
        target === 'village'
          ? 'Recording 3D Clay Village HD video (6s)...'
          : 'Rendering animated Genogram HD video (6s)...'
      );
      setProgress(2);

      let blob: Blob;
      if (target === 'village' && villageCanvasRef.current && viewMode === 'village') {
        blob = await exportLiveCanvasWebm(villageCanvasRef.current, setProgress, 6);
      } else {
        blob = await exportAnimatedGenogramWebm(caseData, setProgress, 6);
      }

      const suffix = target === 'village' && canRecordVillage ? '3DVillage_Video' : 'Genogram_Video';
      const ok = await saveBlobExport(`${caseData.title}_${suffix}`, 'webm', blob, 'Animated WebM Video');
      if (ok) {
        soundEngine.playHeart();
        onToast('Saved HD animated video (.webm)!');
        onClose();
      }
    } catch (err) {
      console.error(err);
      onToast('Failed to generate video.');
    } finally {
      setBusyLabel(null);
      setProgress(0);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#FFFDF7] border-2 border-[#E4D5BA] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#FAF2E1] border-b border-[#E7D9BE]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#58B970] to-[#3B9A53] text-white flex items-center justify-center shadow-ac-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#3E2F20]">Animated Export · Genogram & 3D Village</h2>
              <p className="text-[11px] font-semibold text-[#8C7A66]">
                3D characters and relationship lines stay alive in your exported files
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={Boolean(busyLabel)}
            className="p-1.5 rounded-xl text-[#7D664E] hover:bg-[#EFE3CA] disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Target selector for GIF / Video */}
          <div className="flex items-center justify-between gap-2 bg-[#FAF4E8] p-2.5 rounded-2xl border border-[#E8DBC2]">
            <span className="text-xs font-extrabold text-[#5C4936] pl-1">GIF / Video Source</span>
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-full border border-[#DECFA9] text-[11px] font-bold">
              <button
                onClick={() => setTarget('genogram')}
                disabled={Boolean(busyLabel)}
                className={`px-3 py-1 rounded-full transition-colors ${
                  target === 'genogram'
                    ? 'bg-[#58B970] text-white'
                    : 'text-[#7C6853] hover:bg-[#FAF2E1]'
                }`}
              >
                📐 Animated Genogram
              </button>
              <button
                onClick={() => canRecordVillage && setTarget('village')}
                disabled={Boolean(busyLabel) || !canRecordVillage}
                title={
                  canRecordVillage
                    ? 'Record the live 3D Clay Village view'
                    : 'Switch to the 3D Clay Village tab first to record it'
                }
                className={`px-3 py-1 rounded-full transition-colors ${
                  target === 'village' && canRecordVillage
                    ? 'bg-[#58B970] text-white'
                    : canRecordVillage
                      ? 'text-[#7C6853] hover:bg-[#FAF2E1]'
                      : 'text-stone-300 cursor-not-allowed'
                }`}
              >
                🌳 3D Clay Village
              </button>
            </div>
          </div>

          {/* 3 Export Format Cards */}
          <div className="space-y-2.5">
            {/* 1. Interactive HTML */}
            <button
              onClick={handleExportHtml}
              disabled={Boolean(busyLabel)}
              className="w-full text-left flex items-start gap-3.5 p-3.5 rounded-2xl bg-[#F2FAF3] hover:bg-[#E7F6E9] border-2 border-[#BCE3C5] transition-all disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-[#48A96B] text-white flex items-center justify-center shrink-0 shadow-ac-sm">
                <Globe className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#225734]">
                    Interactive Offline HTML (.html)
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#368F4D] text-white text-[9.5px] font-extrabold">
                    Recommended
                  </span>
                </div>
                <p className="text-[11px] text-[#496F53] mt-0.5 leading-snug">
                  Packages the <strong>exact same 3D paper-clay village, animated genogram, and ecomap</strong> into one self-contained offline file that opens in any browser.
                </p>
              </div>
            </button>

            {/* 2. Animated GIF */}
            <button
              onClick={handleExportGif}
              disabled={Boolean(busyLabel)}
              className="w-full text-left flex items-start gap-3.5 p-3.5 rounded-2xl bg-[#FFF9EB] hover:bg-[#FFF2D4] border-2 border-[#EBD6A0] transition-all disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-[#E59B2C] text-white flex items-center justify-center shrink-0 shadow-ac-sm">
                <ImagePlay className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-extrabold text-[#6E4910]">
                  Looping Animated GIF (.gif)
                </div>
                <p className="text-[11px] text-[#856530] mt-0.5 leading-snug">
                  Drop directly into PowerPoint, Google Slides, Notion, or messaging apps for seamless auto-looping playback.
                </p>
              </div>
            </button>

            {/* 3. HD WebM Video */}
            <button
              onClick={handleExportWebm}
              disabled={Boolean(busyLabel)}
              className="w-full text-left flex items-start gap-3.5 p-3.5 rounded-2xl bg-white hover:bg-[#FAF4E8] border-2 border-[#E4D5BA] transition-all disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-[#5A8CC8] text-white flex items-center justify-center shrink-0 shadow-ac-sm">
                <Film className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-extrabold text-[#2D4D73]">
                  HD Animated Video (.webm · 6s)
                </div>
                <p className="text-[11px] text-[#66788E] mt-0.5 leading-snug">
                  Smooth 30fps HD video ready for case conference presentations and video editing.
                </p>
              </div>
            </button>
          </div>

          {/* Live Progress Bar */}
          {busyLabel && (
            <div className="p-3 rounded-2xl bg-[#E9FBF0] border border-[#A3D9B5] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#1E6B3A]">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {busyLabel}
                </span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white overflow-hidden border border-[#B7E4C7]">
                <div
                  className="h-full bg-[#48A96B] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
