import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  ClipboardCopy,
  Code2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_GOOGLE_SHEET_WEBHOOK_URL,
  GOOGLE_APPS_SCRIPT_DASHBOARD_CODE,
  fetchRecordsFromGoogleSheet,
  type SheetStudentRecord,
} from '../../utils/googleSheets';
import {
  downloadQuizRecordsCsv,
  loadQuizRecords,
  type QuizRecord,
} from '../../utils/quizRecords';

interface DashboardModeProps {
  webhookUrl?: string;
}

interface StudentSummary {
  name: string;
  attempts: number;
  avgAccuracy: number;
  bestAccuracy: number;
  perfectCount: number;
  latestAt: string;
  latestSetTitle: string;
  wrongCountMap: Map<string, number>;
}

function formatDisplayDate(raw: string): string {
  if (!raw) return '-';
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleString('ko-KR', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return raw;
}

export const DashboardMode: React.FC<DashboardModeProps> = ({ webhookUrl }) => {
  const [sheetRecords, setSheetRecords] = useState<SheetStudentRecord[]>([]);
  const [localRecords, setLocalRecords] = useState<QuizRecord[]>(() =>
    loadQuizRecords()
  );
  const [loading, setLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [sheetConnected, setSheetConnected] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [showScriptGuide, setShowScriptGuide] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const effectiveWebhook =
    webhookUrl?.trim() || DEFAULT_GOOGLE_SHEET_WEBHOOK_URL;

  const refreshData = useCallback(async () => {
    setLocalRecords(loadQuizRecords());
    setLoading(true);
    setSyncMessage(null);
    const res = await fetchRecordsFromGoogleSheet(effectiveWebhook);
    if (res.ok) {
      setSheetRecords(res.records);
      setSheetConnected(true);
      setSyncMessage(
        `구글 시트에서 실시간 성적 ${res.records.length}건을 불러왔습니다.`
      );
    } else {
      setSheetConnected(false);
      setSyncMessage(res.message ?? null);
    }
    setLoading(false);
  }, [effectiveWebhook]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Combine Google Sheet records + local records (avoid duplicating when sheet is connected)
  const allRecords: SheetStudentRecord[] = useMemo(() => {
    if (sheetConnected && sheetRecords.length > 0) {
      return sheetRecords;
    }
    return localRecords.map((r) => ({
      id: r.id,
      submittedAt: r.submittedAt,
      classCode: '',
      studentName: r.studentName,
      setTitle: r.setTitle,
      quizModeLabel: r.quizModeLabel,
      score: r.score,
      total: r.total,
      accuracy: r.accuracy,
      wrongWords: r.wrongWords,
      source: 'local' as const,
    }));
  }, [sheetConnected, sheetRecords, localRecords]);

  // Aggregate per-student summaries
  const studentSummaries: StudentSummary[] = useMemo(() => {
    const map = new Map<
      string,
      {
        attempts: number;
        sumAcc: number;
        bestAcc: number;
        perfectCount: number;
        latestAt: string;
        latestSetTitle: string;
        wrongCountMap: Map<string, number>;
      }
    >();

    for (const rec of allRecords) {
      const name = rec.studentName.trim() || '(이름 없음)';
      const entry = map.get(name) ?? {
        attempts: 0,
        sumAcc: 0,
        bestAcc: 0,
        perfectCount: 0,
        latestAt: rec.submittedAt,
        latestSetTitle: rec.setTitle,
        wrongCountMap: new Map<string, number>(),
      };

      entry.attempts += 1;
      entry.sumAcc += rec.accuracy;
      if (rec.accuracy > entry.bestAcc) entry.bestAcc = rec.accuracy;
      if (rec.accuracy === 100) entry.perfectCount += 1;

      if (rec.wrongWords && rec.wrongWords !== '없음') {
        for (const w of rec.wrongWords.split(',')) {
          const clean = w.trim();
          if (clean) {
            entry.wrongCountMap.set(
              clean,
              (entry.wrongCountMap.get(clean) ?? 0) + 1
            );
          }
        }
      }

      map.set(name, entry);
    }

    return Array.from(map.entries())
      .map(([name, e]) => ({
        name,
        attempts: e.attempts,
        avgAccuracy: Math.round(e.sumAcc / e.attempts),
        bestAccuracy: e.bestAcc,
        perfectCount: e.perfectCount,
        latestAt: e.latestAt,
        latestSetTitle: e.latestSetTitle,
        wrongCountMap: e.wrongCountMap,
      }))
      .sort((a, b) => b.attempts - a.attempts || b.avgAccuracy - a.avgAccuracy);
  }, [allRecords]);

  // Aggregate top missed words across the whole class
  const topWrongWords = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rec of allRecords) {
      if (!rec.wrongWords || rec.wrongWords === '없음') continue;
      for (const w of rec.wrongWords.split(',')) {
        const clean = w.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [allRecords]);

  // Global KPI metrics
  const totalStudents = studentSummaries.length;
  const totalAttempts = allRecords.length;
  const overallAvg =
    totalAttempts > 0
      ? Math.round(
          allRecords.reduce((acc, r) => acc + r.accuracy, 0) / totalAttempts
        )
      : 0;
  const totalPerfect = allRecords.filter((r) => r.accuracy === 100).length;

  // Filtered detailed records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (selectedStudent && r.studentName !== selectedStudent) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.setTitle.toLowerCase().includes(q) ||
        r.wrongWords.toLowerCase().includes(q) ||
        r.quizModeLabel.toLowerCase().includes(q)
      );
    });
  }, [allRecords, selectedStudent, searchQuery]);

  const handleDownloadCsv = () => {
    const exportRows: QuizRecord[] = filteredRecords.map((r) => ({
      id: r.id,
      submittedAt: r.submittedAt,
      studentName: r.studentName,
      setTitle: r.setTitle,
      quizModeLabel: r.quizModeLabel,
      score: r.score,
      total: r.total,
      accuracy: r.accuracy,
      wrongWords: r.wrongWords,
      syncedToSheet: r.source === 'google-sheet',
    }));
    downloadQuizRecordsCsv(exportRows);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_DASHBOARD_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
      {/* Top Header */}
      <section className="rounded-3xl bg-slate-900/95 border border-sky-500/30 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold">
              <BarChart3 className="w-3.5 h-3.5" />
              교사용 실시간 성적 모니터링
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
              학생 학습 현황 대시보드
            </h1>
            <p className="text-xs md:text-sm text-slate-400">
              학생별 21일 미션 진행률, 평균 점수, 자주 틀리는 오답 단어를 한눈에 확인하세요.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshData()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>구글 시트 새로고침</span>
            </button>

            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs md:text-sm transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>엑셀(CSV) 저장</span>
            </button>

            <button
              type="button"
              onClick={() => setShowScriptGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs border border-slate-700 transition"
            >
              <Code2 className="w-4 h-4" />
              <span>실시간 시트 연동 코드</span>
            </button>
          </div>
        </div>

        {/* Sync Status Banner */}
        {syncMessage && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs md:text-sm font-bold flex flex-wrap items-center justify-between gap-2 border ${
              sheetConnected
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {sheetConnected ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{syncMessage}</span>
            </div>
            {!sheetConnected && (
              <button
                type="button"
                onClick={() => setShowScriptGuide(true)}
                className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition"
              >
                연동 코드 보기 →
              </button>
            )}
          </div>
        )}

        {/* Collapsible Apps Script doGet Setup Guide */}
        {showScriptGuide && (
          <div className="rounded-2xl bg-slate-950 border border-amber-400/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs md:text-sm font-extrabold text-amber-300">
                구글 시트 실시간 대시보드 연결 방법 (1분)
              </div>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>코드 복사됨!</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    <span>전체 코드 복사 (doPost + doGet)</span>
                  </>
                )}
              </button>
            </div>
            <ol className="text-xs text-slate-300 space-y-1 list-decimal list-inside">
              <li>구글 시트 → <strong>확장 프로그램 → Apps Script</strong>를 엽니다.</li>
              <li>기존 코드를 위 <strong>「전체 코드 복사」</strong> 내용으로 덮어쓰고 저장합니다.</li>
              <li>우측 상단 <strong>배포 → 배포 관리 → 연필(수정) → 버전: 새 버전 → 배포</strong>를 누르면 완료! (기존 URL 그대로 유지됩니다)</li>
            </ol>
            <pre className="max-h-48 overflow-auto rounded-xl bg-slate-900 border border-slate-800 p-3 text-[11px] text-slate-300 font-mono">
              {GOOGLE_APPS_SCRIPT_DASHBOARD_CODE}
            </pre>
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
              <Users className="w-4 h-4" />
              <span>참여 학생 수</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {totalStudents}
              <span className="text-sm font-sans text-slate-400">명</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <BarChart3 className="w-4 h-4" />
              <span>총 응시 횟수</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {totalAttempts}
              <span className="text-sm font-sans text-slate-400">건</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Trophy className="w-4 h-4" />
              <span>전체 평균 점수</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {overallAvg}
              <span className="text-sm font-sans text-slate-400">%</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-violet-300">
              <span>🌟</span>
              <span>100점 만점 달성</span>
            </div>
            <div className="text-2xl md:text-3xl font-extrabold text-white font-mono">
              {totalPerfect}
              <span className="text-sm font-sans text-slate-400">건</span>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Student Progress Cards */}
      <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              학생별 21일 미션 & 성적 요약 ({studentSummaries.length}명)
            </h2>
            <p className="text-xs text-slate-400">
              학생 카드를 클릭하면 아래 상세 기록이 해당 학생 기준으로 필터링됩니다.
            </p>
          </div>
          {selectedStudent && (
            <button
              type="button"
              onClick={() => setSelectedStudent(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-extrabold"
            >
              <span>필터: {selectedStudent}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {studentSummaries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
            표시할 학생 성적 데이터가 아직 없습니다. 학생이 퀴즈를 완료하면 여기에 자동으로 집계됩니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {studentSummaries.map((st) => {
              const isSelected = selectedStudent === st.name;
              const missionPct = Math.min(100, Math.round((st.attempts / 21) * 100));
              const topMissed = Array.from(st.wrongCountMap.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3);

              return (
                <button
                  key={st.name}
                  type="button"
                  onClick={() =>
                    setSelectedStudent((prev) =>
                      prev === st.name ? null : st.name
                    )
                  }
                  className={`text-left rounded-2xl border-2 p-4 space-y-3 transition ${
                    isSelected
                      ? 'bg-sky-500/10 border-sky-400 shadow-lg'
                      : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-extrabold text-white">
                        {st.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                        최근: {formatDisplayDate(st.latestAt)}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-extrabold font-mono">
                      평균 {st.avgAccuracy}%
                    </span>
                  </div>

                  {/* 21-day progress */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-400">21일 미션</span>
                      <span className="text-amber-300 font-mono">
                        {st.attempts} / 21회 ({missionPct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                        style={{ width: `${missionPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>최고점 {st.bestAccuracy}%</span>
                    <span>만점 {st.perfectCount}회</span>
                  </div>

                  {topMissed.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-800/80">
                      {topMissed.map(([word, cnt]) => (
                        <span
                          key={word}
                          className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-bold"
                        >
                          {word} ({cnt})
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Class-Wide Frequently Missed Words */}
      {topWrongWords.length > 0 && (
        <section className="rounded-3xl bg-slate-900/95 border border-rose-500/25 p-5 md:p-6 shadow-xl space-y-3">
          <div>
            <h2 className="text-base md:text-lg font-extrabold text-rose-300">
              📌 학생들이 가장 많이 틀린 단어 TOP {topWrongWords.length}
            </h2>
            <p className="text-xs text-slate-400">
              수업 시간에 집중 복습하면 좋은 취약 어휘 목록입니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {topWrongWords.map(([word, count]) => (
              <span
                key={word}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-sm font-extrabold text-white"
              >
                <span>{word}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/25 text-rose-200 text-xs font-mono">
                  {count}회
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Submissions Table */}
      <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-white">
            전체 상세 제출 기록 ({filteredRecords.length}건)
          </h2>
          <div className="flex items-center gap-2 rounded-xl bg-slate-950 border border-slate-700 focus-within:border-sky-400 px-3 py-2 w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="이름, 단어장, 오답 단어 검색..."
              className="bg-transparent text-xs md:text-sm text-white outline-none w-full"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
            검색 조건에 맞는 기록이 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full text-left text-xs md:text-sm">
              <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">제출일시</th>
                  <th className="px-4 py-3">이름</th>
                  <th className="px-4 py-3">단어장</th>
                  <th className="px-4 py-3">유형</th>
                  <th className="px-4 py-3">점수</th>
                  <th className="px-4 py-3">틀린 단어</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-slate-950/50">
                {filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-900/70">
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {formatDisplayDate(rec.submittedAt)}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-white whitespace-nowrap">
                      {rec.studentName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300 max-w-[180px] truncate">
                      {rec.setTitle || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-sky-300 whitespace-nowrap">
                      {rec.quizModeLabel || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                      <span
                        className={
                          rec.accuracy === 100
                            ? 'text-amber-300'
                            : rec.accuracy >= 80
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }
                      >
                        {rec.score}/{rec.total} ({rec.accuracy}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-rose-300 max-w-xs truncate">
                      {rec.wrongWords || '없음'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
