import React from 'react';
import { BarChart3, BookOpen, ClipboardCheck, Sparkles, Trophy } from 'lucide-react';
import type { AppMode } from '../../types/vocab';

interface TopNavProps {
  mode: AppMode;
  setTitle: string;
  vocabCount: number;
  isStudentLinkMode: boolean;
  isDashboardOnlyMode?: boolean;
  onChangeMode: (mode: AppMode) => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  mode,
  setTitle,
  vocabCount,
  isStudentLinkMode,
  isDashboardOnlyMode = false,
  onChangeMode,
}) => {
  return (
    <header className="sticky top-0 z-50 isolate bg-slate-950/95 backdrop-blur-md border-b border-slate-800/90">
      <div className="max-w-[1360px] mx-auto px-4 md:px-8 h-16 md:h-20 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 md:w-11 md:h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-glow-emerald shrink-0">
            <BookOpen className="w-6 h-6 text-slate-950" />
          </div>
          <div className="min-w-0">
            <div className="text-base md:text-lg font-extrabold text-white tracking-tight truncate">
              단어 퀴즈 마스터 스튜디오
            </div>
            <div className="hidden sm:block text-xs text-slate-400 truncate">
              현재 단어장:{' '}
              <span className="text-emerald-300 font-semibold">{setTitle}</span>
              <span className="text-slate-500"> · {vocabCount}개</span>
            </div>
          </div>
        </div>

        {/* Student Share Link or Dedicated Dashboard Link */}
        {isStudentLinkMode ? (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 font-extrabold text-xs md:text-sm shrink-0">
            <ClipboardCheck className="w-4 h-4" />
            <span>학생 단어 학습 · 퀴즈</span>
          </span>
        ) : isDashboardOnlyMode ? (
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-extrabold text-xs md:text-sm">
              <BarChart3 className="w-4 h-4" />
              <span>교사용 현황 대시보드</span>
            </span>
          </div>
        ) : (
          <nav className="flex items-center p-1 rounded-2xl bg-slate-900 border border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => onChangeMode('extract')}
              className={`inline-flex items-center gap-1.5 px-3.5 md:px-5 py-2 md:py-2.5 rounded-xl font-extrabold text-xs md:text-sm transition ${
                mode === 'extract'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>문장 입력 · 단어 추출</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('learn')}
              className={`inline-flex items-center gap-1.5 px-3.5 md:px-5 py-2 md:py-2.5 rounded-xl font-extrabold text-xs md:text-sm transition ${
                mode === 'learn'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>단어 학습 & 퀴즈</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('dashboard')}
              className={`inline-flex items-center gap-1.5 px-3.5 md:px-5 py-2 md:py-2.5 rounded-xl font-extrabold text-xs md:text-sm transition ${
                mode === 'dashboard'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>현황 대시보드</span>
            </button>
          </nav>
        )}
      </div>
    </header>
  );
};
