import React from 'react';
import { CaseRecord } from '../types/case';
import { FolderOpen, FilePlus2, Trash2, Upload, Download } from 'lucide-react';

interface CaseSidebarProps {
  cases: CaseRecord[];
  activeCaseId: string;
  onSelectCase: (id: string) => void;
  onCreateCase: () => void;
  onDeleteCase: (id: string) => void;
  onImportCase: () => void;
  onExportCase: () => void;
}

export const CaseSidebar: React.FC<CaseSidebarProps> = ({
  cases,
  activeCaseId,
  onSelectCase,
  onCreateCase,
  onDeleteCase,
  onImportCase,
  onExportCase,
}) => {
  return (
    <aside className="no-print w-60 shrink-0 flex flex-col h-full bg-[#FAF2E1] border-r-2 border-[#E6D7BD]">
      <div className="p-3.5 border-b border-[#E6D7BD]">
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#5E4832]">
            <FolderOpen className="w-4 h-4 text-ac-leaf" />
            Cases ({cases.length})
          </span>
          <button
            onClick={onCreateCase}
            className="ac-pill-btn flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-ac-leaf text-white hover:bg-ac-leafDark shadow-ac-sm"
          >
            <FilePlus2 className="w-3 h-3" />
            New Case
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onImportCase}
            className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-white border border-[#E2D3B8] text-[11px] font-bold text-ac-ink hover:bg-[#FFF9EC]"
          >
            <Upload className="w-3 h-3 text-sky-600" />
            Import
          </button>
          <button
            onClick={onExportCase}
            className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-white border border-[#E2D3B8] text-[11px] font-bold text-ac-ink hover:bg-[#FFF9EC]"
          >
            <Download className="w-3 h-3 text-emerald-600" />
            Backup
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {cases.map((c) => {
          const active = c.id === activeCaseId;
          return (
            <div
              key={c.id}
              onClick={() => onSelectCase(c.id)}
              className={`group cursor-pointer p-3 rounded-2xl border-2 transition-all ${
                active
                  ? 'bg-[#FFFDF7] border-ac-leaf shadow-ac-sm'
                  : 'bg-[#FFFBF2]/70 border-transparent hover:border-[#DFD0B5] hover:bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-xs font-extrabold text-ac-ink leading-snug line-clamp-2">
                  {c.title}
                </div>
                {cases.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCase(c.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-stone-400 hover:text-rose-500 hover:bg-rose-50 transition-opacity"
                    title="Delete case"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-[#8C7A66]">
                <span>{c.caseNumber}</span>
                <span>{c.people.length} People · {c.ecoSystems.length} Systems</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-[#E6D7BD] bg-[#F5EAD3]/70 text-[10.5px] text-[#7D6852] leading-relaxed">
        <div className="font-extrabold text-[#4E3B28] mb-0.5">🌿 Offline Local Auto-Save</div>
        Case data stays safely on your computer and is never sent to external servers.
      </div>
    </aside>
  );
};
