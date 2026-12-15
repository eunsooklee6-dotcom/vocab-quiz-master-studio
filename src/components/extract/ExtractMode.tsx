import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Globe,
  Link2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Zap,
} from 'lucide-react';
import type { VocabItem, VocabSetData } from '../../types/vocab';
import {
  GRADE_LEVEL_OPTIONS,
  generateGradeExamplesForList,
} from '../../utils/exampleGenerator';
import { buildVocabExtractPrompt } from '../../utils/promptBuilder';
import {
  clearQuizRecords,
  downloadQuizRecordsCsv,
  loadQuizRecords,
  type QuizRecord,
} from '../../utils/quizRecords';
import {
  buildSharedVocabLinkSync,
  createShortSharedVocabLink,
} from '../../utils/shareLink';
import { parseVocabJson } from '../../utils/vocabStorage';
import { enrichVocabOnline, extractVocabularyFromText } from '../../utils/wordExtractor';
import { VocabEditor } from './VocabEditor';

interface ExtractModeProps {
  vocabSet: VocabSetData;
  onUpdateVocabSet: (next: VocabSetData) => void;
  onResetPreset: () => void;
  onStartLearning: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back below
  }

  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const ExtractMode: React.FC<ExtractModeProps> = ({
  vocabSet,
  onUpdateVocabSet,
  onResetPreset,
  onStartLearning,
}) => {
  const [maxWords, setMaxWords] = useState<number>(100);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Online enrichment state
  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<string>('');

  // AI Prompt + JSON panel state
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [jsonInput, setJsonInput] = useState('');

  // Share link state (creates ultra-short ?id= link on click and caches per updatedAt)
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [creatingShareLink, setCreatingShareLink] = useState(false);
  const [showShareBox, setShowShareBox] = useState(false);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [shareUrlStamp, setShareUrlStamp] = useState<string>('');

  // Invalidate cached short link whenever vocabSet changes
  useEffect(() => {
    if (shareUrlStamp && shareUrlStamp !== vocabSet.updatedAt) {
      setShareUrl('');
      setShareUrlStamp('');
    }
  }, [vocabSet.updatedAt, shareUrlStamp]);

  // Saved student quiz records
  const [records, setRecords] = useState<QuizRecord[]>(() => loadQuizRecords());
  const [showRecordsPanel, setShowRecordsPanel] = useState(true);

  useEffect(() => {
    setRecords(loadQuizRecords());
  }, []);

  const showNotice = (msg: string) => {
    setError(null);
    setNotice(msg);
  };

  const showError = (msg: string) => {
    setNotice(null);
    setError(msg);
  };

  const handleInstantExtract = async (alsoStartQuiz: boolean) => {
    if (!vocabSet.sourceText.trim()) {
      showError('먼저 학습할 영어 문장(지문·대화)을 입력해 주세요.');
      return;
    }

    const extracted = extractVocabularyFromText(vocabSet.sourceText, {
      maxWords,
      targetGrade: vocabSet.targetGrade,
    });

    if (extracted.length === 0) {
      showError('문장에서 추출할 수 있는 영어 단어를 찾지 못했습니다.');
      return;
    }

    onUpdateVocabSet({
      ...vocabSet,
      vocabulary: extracted,
      updatedAt: new Date().toISOString(),
    });

    const missingCount = extracted.filter((v) => !v.meaning.trim()).length;
    if (missingCount === 0) {
      showNotice(`핵심 단어 ${extracted.length}개를 추출했습니다! 바로 학습과 퀴즈를 시작할 수 있어요.`);
      if (alsoStartQuiz) onStartLearning();
      return;
    }

    // Try online auto-fill for missing meanings & sentence translations
    setEnriching(true);
    setEnrichProgress(`0 / ${extracted.length}`);
    try {
      const enriched = await enrichVocabOnline(extracted, (done, total) => {
        setEnrichProgress(`${done} / ${total}`);
      });
      onUpdateVocabSet({
        ...vocabSet,
        vocabulary: enriched,
        updatedAt: new Date().toISOString(),
      });
      const stillMissing = enriched.filter((v) => !v.meaning.trim()).length;
      if (stillMissing === 0) {
        showNotice(`핵심 단어 ${enriched.length}개와 뜻·예문 해석을 자동으로 채웠습니다!`);
      } else {
        showNotice(
          `핵심 단어 ${enriched.length}개를 추출했습니다 (${stillMissing}개는 아래 편집기에서 뜻을 입력하거나 AI JSON을 이용해 주세요).`
        );
      }
      if (alsoStartQuiz) onStartLearning();
    } catch {
      showNotice(`핵심 단어 ${extracted.length}개를 추출했습니다!`);
      if (alsoStartQuiz) onStartLearning();
    } finally {
      setEnriching(false);
      setEnrichProgress('');
    }
  };

  const handleEnrichCurrent = async () => {
    if (vocabSet.vocabulary.length === 0) return;
    setEnriching(true);
    setEnrichProgress(`0 / ${vocabSet.vocabulary.length}`);
    try {
      const enriched = await enrichVocabOnline(vocabSet.vocabulary, (done, total) => {
        setEnrichProgress(`${done} / ${total}`);
      });
      onUpdateVocabSet({
        ...vocabSet,
        vocabulary: enriched,
        updatedAt: new Date().toISOString(),
      });
      showNotice('빈 뜻 · 발음 · 예문 해석 자동 채우기가 완료되었습니다.');
    } catch {
      showError('자동 채우기 중 네트워크 오류가 발생했습니다.');
    } finally {
      setEnriching(false);
      setEnrichProgress('');
    }
  };

  const handleGenerateGradeExamples = async () => {
    if (vocabSet.vocabulary.length === 0) {
      showError('예문을 생성할 단어가 없습니다. 먼저 단어를 추출하거나 추가해 주세요.');
      return;
    }
    setEnriching(true);
    setEnrichProgress(`0 / ${vocabSet.vocabulary.length}`);
    try {
      const updated = await generateGradeExamplesForList(
        vocabSet.vocabulary,
        vocabSet.targetGrade,
        (done, total) => {
          setEnrichProgress(`${done} / ${total}`);
        }
      );
      onUpdateVocabSet({
        ...vocabSet,
        vocabulary: updated,
        updatedAt: new Date().toISOString(),
      });
      showNotice(
        `[${vocabSet.targetGrade}] 수준에 맞는 예문 ${updated.length}개가 자동 생성되었습니다!`
      );
    } catch {
      showError('학년별 예문 생성 중 오류가 발생했습니다.');
    } finally {
      setEnriching(false);
      setEnrichProgress('');
    }
  };

  const generatedPrompt = buildVocabExtractPrompt({
    title: vocabSet.title,
    targetGrade: vocabSet.targetGrade,
    sourceText: vocabSet.sourceText,
    maxWords,
  });

  const handleCopyPrompt = async () => {
    const ok = await copyTextToClipboard(generatedPrompt);
    if (ok) {
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2400);
    } else {
      showError('클립보드 복사에 실패했습니다. 프롬프트 미리보기에서 직접 복사해 주세요.');
      setShowPromptPreview(true);
    }
  };

  const handleApplyJson = () => {
    if (!jsonInput.trim()) {
      showError('적용할 JSON 코드를 먼저 붙여넣어 주세요.');
      return;
    }
    const result = parseVocabJson(jsonInput, vocabSet);
    if (result.ok) {
      onUpdateVocabSet(result.data);
      setJsonInput('');
      showNotice(
        `AI JSON 일괄 적용 완료! 단어 ${result.data.vocabulary.length}개가 채워졌습니다.`
      );
    } else {
      showError(result.error);
    }
  };

  const handleCopyShareLink = async () => {
    if (vocabSet.vocabulary.length === 0) {
      showError('공유할 단어가 없습니다. 먼저 단어를 추출해 주세요.');
      return;
    }

    // Reuse cached short link if vocabSet hasn't changed
    if (shareUrl && shareUrlStamp === vocabSet.updatedAt) {
      setShowShareBox(true);
      const ok = await copyTextToClipboard(shareUrl);
      if (ok) {
        setCopiedShareLink(true);
        showNotice(
          `짧은 학생 공유 링크가 복사되었습니다! (단어 ${vocabSet.vocabulary.length}개 포함)`
        );
        window.setTimeout(() => setCopiedShareLink(false), 2400);
      } else {
        showError('자동 복사가 차단되었습니다. 아래 공유 링크 칸에서 직접 복사해 주세요.');
      }
      return;
    }

    setCreatingShareLink(true);
    setShowShareBox(true);
    try {
      const { url, isShort } = await createShortSharedVocabLink(vocabSet);
      setShareUrl(url);
      setShareUrlStamp(vocabSet.updatedAt);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        setCopiedShareLink(true);
        showNotice(
          isShort
            ? `짧은 학생 공유 링크가 생성·복사되었습니다! (단어 ${vocabSet.vocabulary.length}개 포함)`
            : `학생 공유 링크가 복사되었습니다! (단어 ${vocabSet.vocabulary.length}개 포함)`
        );
        window.setTimeout(() => setCopiedShareLink(false), 2400);
      } else {
        showNotice(
          `짧은 학생 공유 링크가 생성되었습니다! 아래 [다시 복사] 버튼을 눌러 복사하세요.`
        );
      }
    } catch {
      const fallback = buildSharedVocabLinkSync(vocabSet);
      setShareUrl(fallback);
      setShareUrlStamp(vocabSet.updatedAt);
      showError('짧은 링크 생성 중 오류가 발생해 기본 링크로 대체했습니다.');
    } finally {
      setCreatingShareLink(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(vocabSet, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(vocabSet.title || 'vocab-set').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseVocabJson(text, vocabSet);
      if (result.ok) {
        onUpdateVocabSet(result.data);
        showNotice(`JSON 파일 불러오기 완료! (${result.data.vocabulary.length}개 단어)`);
      } else {
        showError(result.error);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
      {/* Top Action Bar */}
      <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              문장 입력 → 단어 추출 → 학습 · 퀴즈 원스톱
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
              학습 문장에서 핵심 단어 추출하기
            </h1>
            <p className="text-xs md:text-sm text-slate-400">
              영어 문장이나 본문을 붙여넣고 버튼을 누르면 필요한 단어와 실제 예문을 뽑아 단어장 & 퀴즈로 만들어줍니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={creatingShareLink}
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sky-300 font-bold text-xs md:text-sm border border-slate-700 transition"
            >
              {creatingShareLink ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>짧은 링크 생성 중...</span>
                </>
              ) : copiedShareLink ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>짧은 링크 복사됨!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" />
                  <span>학생 공유 링크</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onStartLearning}
              disabled={vocabSet.vocabulary.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm transition shadow-lg"
            >
              <span>학습 & 퀴즈 시작하기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Student Share Link Box (shows exact URL + 1-click new tab preview) */}
        {showShareBox && vocabSet.vocabulary.length > 0 && (
          <div className="rounded-2xl bg-slate-950/90 border border-sky-500/40 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs md:text-sm font-extrabold text-sky-300">
                <Link2 className="w-4 h-4" />
                <span>
                  학생 전용 공유 링크 (단어 {vocabSet.vocabulary.length}개 포함 · 편집 화면 숨김)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowShareBox(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                닫기
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-slate-200 outline-none"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs transition shrink-0"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>다시 복사</span>
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>학생 화면 미리보기</span>
              </a>
            </div>
          </div>
        )}

        {/* Metadata Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-400">단어장 제목</label>
            <input
              type="text"
              value={vocabSet.title}
              onChange={(e) =>
                onUpdateVocabSet({ ...vocabSet, title: e.target.value })
              }
              placeholder="예: 중2 영어 1과 본문 단어"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3.5 py-2.5 text-sm font-bold text-white outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-400">학습 대상 학년 / 난이도</label>
            <select
              value={
                GRADE_LEVEL_OPTIONS.some((o) => o.label === vocabSet.targetGrade)
                  ? vocabSet.targetGrade
                  : '한국 중학교 2학년'
              }
              onChange={(e) =>
                onUpdateVocabSet({ ...vocabSet, targetGrade: e.target.value })
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3.5 py-2.5 text-sm font-bold text-white outline-none"
            >
              {GRADE_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.label}>
                  {opt.label} ({opt.description})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-400">추출할 최대 단어 수</label>
            <select
              value={maxWords}
              onChange={(e) => setMaxWords(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3.5 py-2.5 text-sm font-bold text-white outline-none"
            >
              <option value={100}>100개 (기본 · 최대)</option>
              <option value={80}>80개</option>
              <option value={50}>50개 (긴 지문·단원 전체)</option>
              <option value={30}>30개</option>
              <option value={20}>20개</option>
              <option value={15}>15개</option>
              <option value={10}>10개 (핵심만 빠르게)</option>
            </select>
          </div>
        </div>

        {/* Sentence Input Textarea */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-extrabold text-sky-300">
              학습할 영어 문장 입력 (지문 · 대화 · 스크립트)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onResetPreset}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>샘플 문장 불러오기</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateVocabSet({ ...vocabSet, sourceText: '' })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs font-bold transition"
              >
                비우기
              </button>
            </div>
          </div>

          <textarea
            value={vocabSet.sourceText}
            onChange={(e) =>
              onUpdateVocabSet({ ...vocabSet, sourceText: e.target.value })
            }
            rows={7}
            placeholder="여기에 학습할 영어 문장들을 붙여넣으세요.&#10;예)&#10;You're supposed to wear a costume.&#10;Soon she won't be able to fit into it.&#10;Ever since I got pregnant, I have the strongest maternal instincts."
            className="w-full rounded-2xl bg-slate-950 border-2 border-slate-800 focus:border-sky-400 p-4 text-sm md:text-base text-slate-100 leading-relaxed outline-none resize-y"
          />
        </div>

        {/* Primary Extraction Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={enriching}
              onClick={() => handleInstantExtract(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm md:text-base transition shadow-lg"
            >
              {enriching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>단어 추출 & 뜻 채우는 중 ({enrichProgress})</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  <span>단어 추출하고 바로 학습 · 퀴즈 시작 →</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={enriching}
              onClick={() => handleInstantExtract(false)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-extrabold text-sm transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>단어만 먼저 추출해서 편집하기</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {vocabSet.vocabulary.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={enriching}
                  onClick={handleGenerateGradeExamples}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 text-xs font-extrabold border border-violet-400/40 transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>학년 맞춤 예문 자동 생성</span>
                </button>
                <button
                  type="button"
                  disabled={enriching}
                  onClick={handleEnrichCurrent}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold border border-slate-700 transition"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>빈 뜻 · 해석 자동 채우기</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowAiPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-extrabold border border-amber-400/30 transition"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>AI 정밀 추출 (JSON)</span>
              {showAiPanel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Status Notices */}
        {notice && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 text-xs md:text-sm font-bold text-emerald-200">
            ✓ {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-3 text-xs md:text-sm font-bold text-rose-200">
            ⚠ {error}
          </div>
        )}
      </section>

      {/* Collapsible AI Prompt & JSON Panel (same workflow as youtube-listening-master-studio) */}
      {showAiPanel && (
        <section className="rounded-3xl bg-slate-900/95 border border-amber-500/30 p-5 md:p-6 space-y-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  AI 정밀 추출 & JSON 일괄 적용
                </h2>
                <p className="text-xs md:text-sm text-slate-400">
                  ChatGPT · Gemini · Claude로 발음기호, 문맥 뜻, 예문 해석까지 한 번에 뽑아 적용할 수 있습니다. (유튜브 스튜디오 JSON도 호환)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                JSON 저장
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                JSON 열기
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-sky-300">
                  1. AI 프롬프트 복사하기
                </span>
                <button
                  type="button"
                  onClick={() => setShowPromptPreview((v) => !v)}
                  className="text-xs text-slate-400 hover:text-white underline"
                >
                  {showPromptPreview ? '미리보기 닫기' : '프롬프트 미리보기'}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                위에 입력한 문장이 자동으로 포함된 프롬프트를 복사해 AI에게 붙여넣으세요.
              </p>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm transition"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>프롬프트 복사 완료!</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-4 h-4" />
                    <span>AI 단어 추출 프롬프트 복사</span>
                  </>
                )}
              </button>

              {showPromptPreview && (
                <pre className="max-h-56 overflow-auto rounded-xl bg-slate-900 border border-slate-800 p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
                  {generatedPrompt}
                </pre>
              )}
            </div>

            <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
                <FileJson className="w-4 h-4" />
                <span>2. AI가 생성한 JSON 붙여넣기</span>
              </div>
              <textarea
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                rows={4}
                placeholder='{"vocabulary": [...]} 또는 유튜브 스튜디오 JSON을 붙여넣으세요...'
                className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 p-3 text-xs font-mono text-slate-200 outline-none"
              />
              <button
                type="button"
                onClick={handleApplyJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
              >
                <Wand2 className="w-4 h-4" />
                <span>JSON 일괄 적용하기</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Vocabulary Editor */}
      <section className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 md:p-6 shadow-xl">
        <VocabEditor
          vocabulary={vocabSet.vocabulary}
          targetGrade={vocabSet.targetGrade}
          onChangeVocabulary={(vocabulary: VocabItem[]) =>
            onUpdateVocabSet({
              ...vocabSet,
              vocabulary,
              updatedAt: new Date().toISOString(),
            })
          }
        />
      </section>

      {/* Saved Student Quiz Records & Google Sheet Webhook */}
      <section className="rounded-3xl bg-slate-900/95 border border-sky-500/30 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                저장된 학생 퀴즈 성적 데이터 ({records.length}건)
              </h2>
              <p className="text-xs md:text-sm text-slate-400">
                학생이 이름을 넣고 퀴즈를 완료하면 즉시 여기에 저장되며, 엑셀(CSV)로 내려받을 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRecords(loadQuizRecords())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>새로고침</span>
            </button>
            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => downloadQuizRecordsCsv(records)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>엑셀(CSV) 다운로드</span>
            </button>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('저장된 학생 성적 데이터를 모두 삭제할까요?')) {
                    clearQuizRecords();
                    setRecords([]);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>비우기</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowRecordsPanel((v) => !v)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              {showRecordsPanel ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {showRecordsPanel && (
          <div className="space-y-4">
            {/* Optional Google Sheet Webhook Setting */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl bg-slate-950/90 border border-slate-800 p-4">
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  구글 시트 웹훅 URL (선택 · 입력 시 학생 링크에도 자동 포함)
                </label>
                <input
                  type="url"
                  value={vocabSet.googleSheetWebhookUrl ?? ''}
                  onChange={(e) =>
                    onUpdateVocabSet({
                      ...vocabSet,
                      googleSheetWebhookUrl: e.target.value,
                    })
                  }
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 px-3 py-2 text-xs text-slate-200 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  반 / 클래스 코드 (선택)
                </label>
                <input
                  type="text"
                  value={vocabSet.classCode ?? ''}
                  onChange={(e) =>
                    onUpdateVocabSet({
                      ...vocabSet,
                      classCode: e.target.value,
                    })
                  }
                  placeholder="예: M2-A"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 px-3 py-2 text-xs font-bold text-white outline-none"
                />
              </div>
            </div>

            {records.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs md:text-sm text-slate-400">
                아직 저장된 성적이 없습니다. [단어 학습 & 퀴즈]에서 학생 이름을 입력하고 퀴즈를 완료하면 여기에 자동 기록됩니다.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs md:text-sm">
                  <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3">일시</th>
                      <th className="px-4 py-3">이름</th>
                      <th className="px-4 py-3">유형</th>
                      <th className="px-4 py-3">점수</th>
                      <th className="px-4 py-3">틀린 단어</th>
                      <th className="px-4 py-3">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-950/50">
                    {records.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-900/70">
                        <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                          {new Date(rec.submittedAt).toLocaleString('ko-KR', {
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3 font-extrabold text-white whitespace-nowrap">
                          {rec.studentName}
                        </td>
                        <td className="px-4 py-3 text-xs text-sky-300 whitespace-nowrap">
                          {rec.quizModeLabel}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                          <span className="text-emerald-300">
                            {rec.score}/{rec.total}
                          </span>{' '}
                          <span className="text-slate-400">({rec.accuracy}%)</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-rose-300 max-w-xs truncate">
                          {rec.wrongWords}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              rec.syncedToSheet
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {rec.syncedToSheet ? '시트 전송' : '로컬 저장'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
