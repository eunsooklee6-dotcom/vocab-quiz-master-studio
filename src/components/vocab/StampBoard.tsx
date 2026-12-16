import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  ClipboardCopy,
  Flame,
  Gift,
  Shield,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  MAX_REVIVE_TICKETS,
  clearStudyStamps,
  computeStudyStreak,
  getRemainingReviveTickets,
  getStampLevelInfo,
  useReviveTicket,
  type StudyStamp,
} from '../../utils/stampStorage';

interface StampBoardProps {
  stamps: StudyStamp[];
  studentName?: string;
  onUpdateStamps: (next: StudyStamp[]) => void;
  onStartQuiz: () => void;
}

export const StampBoard: React.FC<StampBoardProps> = ({
  stamps,
  studentName,
  onUpdateStamps,
  onStartQuiz,
}) => {
  const [copied, setCopied] = useState(false);
  const [reviveNotice, setReviveNotice] = useState<string | null>(null);

  const streak = computeStudyStreak(stamps);
  const perfectCount = stamps.filter((s) => s.tier === 'perfect').length;
  const remainingRevives = getRemainingReviveTickets(stamps);
  const level = getStampLevelInfo(stamps.length);

  const handleUseRevive = () => {
    if (remainingRevives <= 0) return;
    const confirmed = window.confirm(
      `🛡️ 부활권(결석 면제권) 1장을 사용할까요?\n아픈 날이나 여행으로 빠진 날도 21일 미션과 연속 기록을 지킬 수 있어요! (남은 부활권: ${remainingRevives}장)`
    );
    if (!confirmed) return;
    const res = useReviveTicket(studentName);
    if (res.ok) {
      onUpdateStamps(res.allStamps);
      setReviveNotice(
        res.rescuedYesterday
          ? '🛡️ 부활권 사용 완료! 어제 결석이 복구되어 연속 학습 기록이 이어집니다!'
          : '🛡️ 부활권(면제권) 사용 완료! 오늘 도장 칸이 안전하게 지켜졌습니다!'
      );
    }
  };

  // 21-day habit mission sheet (21 slots: 7 days x 3 weeks; expands to 42 after 21)
  const totalSlots = Math.max(21, Math.ceil(stamps.length / 21) * 21);
  const slots = Array.from({ length: totalSlots }, (_, idx) => stamps[idx] ?? null);

  const handleCopySummary = async () => {
    const latest = stamps[stamps.length - 1];
    const text = `[단어 퀴즈 스탬프 기록]
- 현재 등급: ${level.emoji} ${level.title}
- 총 획득 스탬프: ${stamps.length}개 (만점 스탬프 ${perfectCount}개)
- 연속 학습일: ${streak}일 연속
${latest ? `- 최근 기록: ${latest.studentName} · ${latest.setTitle} (${latest.score}/${latest.total}, ${latest.accuracy}%)` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Motivation & Stats Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 border border-amber-400/35 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold">
              <span>{level.emoji}</span>
              <span>현재 등급: {level.title}</span>
            </div>
            <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">
              21일 단어 습관 미션 스탬프 판
            </h2>
            <p className="text-xs md:text-sm text-slate-400">
              단어 퀴즈를 끝까지 완료할 때마다 스탬프가 쾅! 21칸을 모두 채워 영어 단어 습관을 완성해 보세요!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              disabled={stamps.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold text-xs md:text-sm border border-slate-700 transition"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>복사됨!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4 text-sky-400" />
                  <span>스탬프 자랑 복사</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onStartQuiz}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
            >
              <span>퀴즈 풀고 스탬프 모으기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stat Pills */}
        <div className="grid grid-cols-3 gap-2.5 md:gap-4">
          <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3 md:p-4 text-center space-y-1">
            <div className="inline-flex items-center justify-center gap-1 text-xs font-bold text-amber-300">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>총 스탬프</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {stamps.length}
              <span className="text-sm text-slate-400 font-sans">개</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3 md:p-4 text-center space-y-1">
            <div className="inline-flex items-center justify-center gap-1 text-xs font-bold text-orange-300">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>연속 학습</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {streak}
              <span className="text-sm text-slate-400 font-sans">일</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3 md:p-4 text-center space-y-1">
            <div className="inline-flex items-center justify-center gap-1 text-xs font-bold text-emerald-300">
              <Trophy className="w-3.5 h-3.5 text-emerald-400" />
              <span>만점 도장</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {perfectCount}
              <span className="text-sm text-slate-400 font-sans">개</span>
            </div>
          </div>
        </div>

        {/* Next Goal Progress */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-300">
              {stamps.length >= 21 ? (
                <span className="text-amber-300">
                  🎉 21일 미션 완주 성공! 다음 21일({level.nextGoal}개) 도전 중!
                </span>
              ) : (
                <>
                  21일 미션 완주까지{' '}
                  <span className="text-amber-300">
                    {21 - stamps.length}개
                  </span>{' '}
                  남았어요!
                </>
              )}
            </span>
            <span className="text-amber-300 font-mono">
              {Math.min(100, Math.round((stamps.length / level.nextGoal) * 100))}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400 transition-all duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((stamps.length / level.nextGoal) * 100)
                )}%`,
              }}
            />
          </div>
        </div>

        {/* Revive / Exemption Tickets (3 tickets for 21-day survival mission) */}
        <div className="rounded-2xl bg-violet-500/10 border border-violet-400/35 p-3.5 md:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs md:text-sm font-extrabold text-violet-200">
                <Shield className="w-4 h-4 text-violet-400" />
                <span>부활권 (결석 면제권)</span>
              </span>
              <div className="flex items-center gap-1">
                {Array.from({ length: MAX_REVIVE_TICKETS }, (_, i) => {
                  const active = i < remainingRevives;
                  return (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                        active
                          ? 'bg-violet-500/25 border-violet-400/60 text-violet-100'
                          : 'bg-slate-900/70 border-slate-700 text-slate-600 line-through'
                      }`}
                    >
                      🛡️ {i + 1}
                    </span>
                  );
                })}
              </div>
              <span className="text-xs font-extrabold text-amber-300">
                남은 {remainingRevives} / {MAX_REVIVE_TICKETS}장
              </span>
            </div>
            <p className="text-[11px] md:text-xs text-slate-300">
              가족 여행이나 아픈 날에 하루 빠져도 포기하지 마세요! 부활권을 쓰면 연속 기록과 21일 도장판이 지켜집니다.
            </p>
            {reviveNotice && (
              <p className="text-xs font-extrabold text-emerald-300 pt-0.5">
                {reviveNotice}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={remainingRevives <= 0}
            onClick={handleUseRevive}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-white font-extrabold text-xs md:text-sm transition shadow shrink-0"
          >
            <Shield className="w-4 h-4" />
            <span>
              {remainingRevives > 0 ? '부활권 1장 쓰기' : '부활권 모두 사용'}
            </span>
          </button>
        </div>
      </section>

      {/* Visual 21-Day Stamp Grid (7 cols x 3 rows on desktop, 3 cols on mobile) */}
      <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm md:text-base font-extrabold text-white">
            <Award className="w-5 h-5 text-amber-400" />
            <span>21일 미션 도장판 ({stamps.length} / {totalSlots})</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span>🌟 100점</span>
            <span>🏆 80점+</span>
            <span>⭐ 완료</span>
            <span>🛡️ 부활권</span>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
          {slots.map((stamp, idx) => {
            const num = idx + 1;
            const isFinal = num % 21 === 0;
            const isWeekly = num % 7 === 0;

            if (!stamp) {
              return (
                <div
                  key={`empty-${num}`}
                  className={`rounded-2xl border-2 border-dashed p-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1 text-center transition ${
                    isFinal
                      ? 'border-amber-400/60 bg-amber-400/[0.08]'
                      : isWeekly
                      ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                      : 'border-slate-800 bg-slate-950/50'
                  }`}
                >
                  {isFinal ? (
                    <span className="text-xl">👑</span>
                  ) : isWeekly ? (
                    <Gift className="w-5 h-5 text-emerald-400/80" />
                  ) : (
                    <div className="w-7 h-7 rounded-full border border-dashed border-slate-700 flex items-center justify-center text-xs font-mono font-bold text-slate-500">
                      {num}
                    </div>
                  )}
                  <span className="text-[10px] font-bold text-slate-400">
                    {isFinal
                      ? `DAY ${num} 완주!`
                      : isWeekly
                      ? `DAY ${num} 보너스`
                      : `DAY ${num}`}
                  </span>
                </div>
              );
            }

            const dateStr = new Date(stamp.earnedAt).toLocaleDateString('ko-KR', {
              month: 'numeric',
              day: 'numeric',
            });

            const tierStyle =
              stamp.tier === 'revive'
                ? 'border-violet-400/70 bg-gradient-to-br from-violet-500/25 to-fuchsia-500/10 text-violet-200'
                : stamp.tier === 'perfect'
                ? 'border-amber-400/70 bg-gradient-to-br from-amber-500/20 to-orange-500/10 text-amber-200'
                : stamp.tier === 'great'
                ? 'border-emerald-400/60 bg-gradient-to-br from-emerald-500/20 to-teal-500/10 text-emerald-200'
                : 'border-sky-400/60 bg-gradient-to-br from-sky-500/20 to-indigo-500/10 text-sky-200';

            const tierLabel =
              stamp.tier === 'revive'
                ? '🛡️ 부활권'
                : stamp.tier === 'perfect'
                ? '🌟 100'
                : stamp.tier === 'great'
                ? '🏆 GREAT'
                : '⭐ GOOD';

            return (
              <div
                key={stamp.id}
                className={`relative rounded-2xl border-2 p-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1 text-center shadow-lg ${tierStyle}`}
                title={`DAY ${num} · ${stamp.studentName} · ${stamp.setTitle} · ${stamp.quizModeLabel}`}
              >
                <span className="absolute top-1 left-1.5 text-[9px] font-mono opacity-70">
                  D-{num}
                </span>
                <div className="-rotate-6 px-2 py-0.5 rounded-full border-2 border-current text-[11px] font-extrabold tracking-tight shadow-sm">
                  {tierLabel}
                </div>
                <div className="text-xs font-extrabold text-white font-mono mt-0.5">
                  {stamp.tier === 'revive'
                    ? '결석 면제'
                    : `${stamp.score}/${stamp.total}`}
                </div>
                <div className="text-[10px] text-slate-300 truncate max-w-full">
                  {dateStr} · {stamp.studentName}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Stamp History Log */}
      {stamps.length > 0 && (
        <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm md:text-base font-extrabold text-white">
              최근 스탬프 획득 기록 ({stamps.length}건)
            </h3>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('이 기기에 저장된 스탬프 기록을 모두 초기화할까요?')) {
                  clearStudyStamps();
                  onUpdateStamps([]);
                  setReviveNotice(null);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>초기화</span>
            </button>
          </div>

          <div className="divide-y divide-slate-800/80 rounded-2xl bg-slate-950/70 border border-slate-800 overflow-hidden">
            {[...stamps].reverse().slice(0, 15).map((s) => (
              <div
                key={s.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs md:text-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span>
                    {s.tier === 'revive'
                      ? '🛡️'
                      : s.tier === 'perfect'
                      ? '🌟'
                      : s.tier === 'great'
                      ? '🏆'
                      : '⭐'}
                  </span>
                  <span className="font-extrabold text-white">{s.studentName}</span>
                  <span className="text-slate-400 truncate max-w-[180px] md:max-w-xs">
                    {s.setTitle}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 text-[11px] font-bold">
                    {s.quizModeLabel}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-extrabold text-emerald-300">
                    {s.tier === 'revive'
                      ? '면제 완료'
                      : `${s.score}/${s.total} (${s.accuracy}%)`}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(s.earnedAt).toLocaleString('ko-KR', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
