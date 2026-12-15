import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Eye,
  Grid,
  Headphones,
  Keyboard,
  Layers,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  Trophy,
  User,
  Volume2,
  XCircle,
} from 'lucide-react';
import { EASY_ENGLISH_DEFINITIONS } from '../../data/easyEnglishDefinitions';
import type { VocabItem, VocabSetData } from '../../types/vocab';
import {
  submitVocabQuizToGoogleSheet,
  type SubmitResult,
} from '../../utils/googleSheets';
import { appendQuizRecord } from '../../utils/quizRecords';

interface VocabModeProps {
  vocabSet: VocabSetData;
  onGoToExtract?: () => void;
}

type VocabTab = 'study' | 'quiz';
type StudyView = 'flashcard' | 'grid';
type QuizMode =
  | 'en-to-ko'
  | 'ko-to-en-choice'
  | 'ko-to-en-typing'
  | 'listen-to-ko'
  | 'en-def-to-en';

interface QuizQuestion {
  vocab: VocabItem;
  options: string[];
  correctAnswer: string;
  blankedExample: string;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeSpeakTimer: number | null = null;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => v.lang === 'en-US' && /Samantha|Google US|Natural/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en-US')) ||
    voices.find((v) => v.lang.startsWith('en'))
  );
}

function speakEnglish(text: string, rate = 0.88): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (activeSpeakTimer !== null) {
      window.clearTimeout(activeSpeakTimer);
      activeSpeakTimer = null;
    }

    const wasBusy = synth.speaking || synth.pending;
    if (wasBusy) {
      synth.cancel();
    }

    const doSpeak = () => {
      const voices = refreshVoices();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = rate;
      const preferred = pickEnglishVoice(voices);
      if (preferred) utter.voice = preferred;
      synth.speak(utter);
    };

    const existingVoices = refreshVoices();
    if (existingVoices.length > 0) {
      if (wasBusy) {
        activeSpeakTimer = window.setTimeout(doSpeak, 45);
      } else {
        doSpeak();
      }
      return;
    }

    // First-ever call before voices finish loading: wait briefly for voiceschanged
    let spoken = false;
    const onVoicesReady = () => {
      if (spoken) return;
      spoken = true;
      synth.removeEventListener?.('voiceschanged', onVoicesReady);
      doSpeak();
    };
    synth.addEventListener?.('voiceschanged', onVoicesReady);
    activeSpeakTimer = window.setTimeout(onVoicesReady, 180);
  } catch {
    // Ignore speech synthesis errors
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeBlankedExample(example: string, word: string): string {
  if (!example) return '';
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'i');
  if (regex.test(example)) {
    return example.replace(regex, ' ( _____ ) ');
  }
  const tokens = word.split(/\s+/).filter((t) => t.length > 2);
  for (const tok of tokens) {
    const tokRe = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*\\b`, 'i');
    if (tokRe.test(example)) {
      return example.replace(tokRe, ' ( _____ ) ');
    }
  }
  return example;
}

function buildQuizQuestions(
  pool: VocabItem[],
  allVocab: VocabItem[],
  mode: QuizMode
): QuizQuestion[] {
  const shuffledPool = shuffleArray(pool);
  return shuffledPool.map((item) => {
    const isKoAnswer = mode === 'en-to-ko' || mode === 'listen-to-ko';
    const correctAnswer = isKoAnswer ? item.meaning : item.word;
    const others = shuffleArray(allVocab.filter((v) => v.id !== item.id))
      .slice(0, 3)
      .map((v) => (isKoAnswer ? v.meaning : v.word));
    const options = shuffleArray([correctAnswer, ...others]);
    return {
      vocab: item,
      options,
      correctAnswer,
      blankedExample: makeBlankedExample(item.example, item.word),
    };
  });
}

function getMasteryKey(setId: string): string {
  return `vqms_vocab_mastered_${setId || 'default'}`;
}

export const VocabMode: React.FC<VocabModeProps> = ({
  vocabSet,
  onGoToExtract,
}) => {
  const vocabulary = useMemo(
    () => (vocabSet.vocabulary ?? []).filter((v) => v.word.trim().length > 0),
    [vocabSet.vocabulary]
  );

  // Quiz requires meaning for meaningful options; fall back to word if empty
  const quizReadyVocab = useMemo(
    () =>
      vocabulary.map((v) => ({
        ...v,
        meaning: v.meaning.trim() || '(뜻 미입력)',
      })),
    [vocabulary]
  );

  const [tab, setTab] = useState<VocabTab>('study');
  const [studyView, setStudyView] = useState<StudyView>('flashcard');
  const [unmasteredOnly, setUnmasteredOnly] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Swipe / drag state for flashcard
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(getMasteryKey(vocabSet.id));
      if (raw) return new Set(JSON.parse(raw) as string[]);
    } catch {
      // Ignore
    }
    return new Set();
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        getMasteryKey(vocabSet.id),
        JSON.stringify(Array.from(masteredIds))
      );
    } catch {
      // Ignore
    }
  }, [masteredIds, vocabSet.id]);

  const studyList = useMemo(
    () =>
      unmasteredOnly
        ? quizReadyVocab.filter((v) => !masteredIds.has(v.id))
        : quizReadyVocab,
    [quizReadyVocab, unmasteredOnly, masteredIds]
  );

  useEffect(() => {
    if (cardIndex >= studyList.length) {
      setCardIndex(0);
      setFlipped(false);
    }
  }, [studyList.length, cardIndex]);

  const currentCard = studyList[cardIndex] ?? null;

  const goToPrevCard = useCallback(() => {
    if (studyList.length === 0) return;
    setFlipped(false);
    setCardIndex((i) => (i - 1 + studyList.length) % studyList.length);
  }, [studyList.length]);

  const goToNextCard = useCallback(() => {
    if (studyList.length === 0) return;
    setFlipped(false);
    setCardIndex((i) => (i + 1) % studyList.length);
  }, [studyList.length]);

  useEffect(() => {
    if (tab !== 'study' || studyView !== 'flashcard' || studyList.length === 0) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPrevCard();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToNextCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, studyView, studyList.length, goToPrevCard, goToNextCard]);

  const handleSwipeStart = (clientX: number, clientY: number) => {
    swipeStartRef.current = { x: clientX, y: clientY };
    didSwipeRef.current = false;
    setIsDragging(true);
  };

  const handleSwipeMove = (clientX: number, clientY: number) => {
    if (!swipeStartRef.current) return;
    const dx = clientX - swipeStartRef.current.x;
    const dy = clientY - swipeStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      didSwipeRef.current = true;
      setDragOffset(Math.max(-140, Math.min(140, dx)));
    }
  };

  const handleSwipeEnd = () => {
    if (!swipeStartRef.current) return;
    const threshold = 45;
    if (dragOffset <= -threshold) {
      goToNextCard();
    } else if (dragOffset >= threshold) {
      goToPrevCard();
    }
    swipeStartRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
    window.setTimeout(() => {
      didSwipeRef.current = false;
    }, 60);
  };

  const toggleMastered = (id: string) => {
    setMasteredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // --- Quiz State ---
  const [quizMode, setQuizMode] = useState<QuizMode>('en-to-ko');
  const [quizCountOption, setQuizCountOption] = useState<'all' | '10'>('all');
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    buildQuizQuestions(quizReadyVocab, quizReadyVocab, 'en-to-ko')
  );
  const [qIndex, setQIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [typingInput, setTypingInput] = useState('');
  const [answeredCurrent, setAnsweredCurrent] = useState(false);
  const [isCurrentCorrect, setIsCurrentCorrect] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongVocabs, setWrongVocabs] = useState<VocabItem[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  // Refresh quiz questions if vocabulary changes while not mid-quiz
  useEffect(() => {
    setQuestions(buildQuizQuestions(quizReadyVocab, quizReadyVocab, quizMode));
    setQIndex(0);
    setSelectedChoice(null);
    setTypingInput('');
    setAnsweredCurrent(false);
    setIsCurrentCorrect(false);
    setShowHint(false);
    setCorrectCount(0);
    setWrongVocabs([]);
    setQuizFinished(false);
  }, [quizReadyVocab]);

  // Certification state
  const [studentName, setStudentName] = useState('');
  const [submittingSheet, setSubmittingSheet] = useState(false);
  const [sheetResult, setSheetResult] = useState<SubmitResult | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [autoSavedStudent, setAutoSavedStudent] = useState<string | null>(null);
  const savedRoundRef = useRef(false);
  const [definitionCache, setDefinitionCache] = useState<Record<string, string>>({});
  const [loadingDef, setLoadingDef] = useState(false);

  const startQuiz = (
    nextMode: QuizMode,
    customPool?: VocabItem[],
    nextCountOpt: 'all' | '10' = quizCountOption
  ) => {
    const rawPool =
      customPool && customPool.length > 0 ? customPool : quizReadyVocab;
    const built = buildQuizQuestions(rawPool, quizReadyVocab, nextMode);
    const sliced =
      !customPool && nextCountOpt === '10' && built.length > 10
        ? built.slice(0, 10)
        : built;
    setQuizMode(nextMode);
    setQuizCountOption(nextCountOpt);
    setQuestions(sliced);
    setQIndex(0);
    setSelectedChoice(null);
    setTypingInput('');
    setAnsweredCurrent(false);
    setIsCurrentCorrect(false);
    setShowHint(false);
    setCorrectCount(0);
    setWrongVocabs([]);
    setQuizFinished(false);
    setSheetResult(null);
    setAutoSavedStudent(null);
    savedRoundRef.current = false;
    setTab('quiz');
  };

  const currentQuestion = questions[qIndex] ?? null;

  // Auto-play audio when a listening quiz question appears
  useEffect(() => {
    if (
      tab !== 'quiz' ||
      quizMode !== 'listen-to-ko' ||
      quizFinished ||
      answeredCurrent ||
      !currentQuestion
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      speakEnglish(currentQuestion.vocab.word, 0.85);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [tab, quizMode, qIndex, quizFinished, answeredCurrent, currentQuestion]);

  // Fetch English-English definition on demand when in en-def-to-en mode
  useEffect(() => {
    if (
      tab !== 'quiz' ||
      quizMode !== 'en-def-to-en' ||
      quizFinished ||
      !currentQuestion
    ) {
      return;
    }
    const vocab = currentQuestion.vocab;
    const key = vocab.word.trim().toLowerCase();
    if (vocab.englishDefinition?.trim() || definitionCache[key]) {
      return;
    }

    // 1. Prefer built-in middle-school-friendly English definition
    const easyDef = EASY_ENGLISH_DEFINITIONS[key];
    if (easyDef) {
      const escaped = vocab.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const masked = easyDef.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '_____');
      setDefinitionCache((prev) => ({ ...prev, [key]: masked }));
      return;
    }

    // 2. Fallback: fetch from dictionaryapi.dev and pick the shortest, simplest definition
    let cancelled = false;
    setLoadingDef(true);
    const lookupWord = key.split(/\s+/)[0];
    fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(lookupWord)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const candidates: string[] = [];
        if (Array.isArray(data) && data[0]?.meanings) {
          for (const m of data[0].meanings as Array<{ definitions?: Array<{ definition?: string }> }>) {
            for (const d of m.definitions ?? []) {
              if (d.definition?.trim()) {
                const cleaned = d.definition.replace(/\s*\([^)]*\)/g, '').trim();
                if (cleaned.length >= 10) candidates.push(cleaned);
              }
            }
          }
        }
        // Pick the shortest clear definition (4~14 words preferred)
        candidates.sort((a, b) => a.length - b.length);
        const def = candidates[0] ?? '';
        if (def) {
          const escaped = vocab.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const masked = def.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '_____');
          setDefinitionCache((prev) => ({ ...prev, [key]: masked }));
        } else {
          setDefinitionCache((prev) => ({
            ...prev,
            [key]: 'Choose the word or expression that best completes the sentence below.',
          }));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDefinitionCache((prev) => ({
          ...prev,
          [key]: 'Choose the word or expression that best completes the sentence below.',
        }));
      })
      .finally(() => {
        if (!cancelled) setLoadingDef(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, quizMode, quizFinished, currentQuestion, definitionCache]);

  const handleSelectOption = (option: string) => {
    if (answeredCurrent || !currentQuestion) return;
    setSelectedChoice(option);
    const ok = option === currentQuestion.correctAnswer;
    setIsCurrentCorrect(ok);
    setAnsweredCurrent(true);
    if (ok) {
      setCorrectCount((c) => c + 1);
    } else {
      setWrongVocabs((prev) => [...prev, currentQuestion.vocab]);
    }
    speakEnglish(currentQuestion.vocab.word, 0.9);
  };

  const handleSubmitTyping = (e: React.FormEvent) => {
    e.preventDefault();
    if (answeredCurrent || !currentQuestion || !typingInput.trim()) return;
    const norm = (s: string) =>
      s.trim().toLowerCase().replace(/\s+/g, ' ');
    const ok = norm(typingInput) === norm(currentQuestion.correctAnswer);
    setIsCurrentCorrect(ok);
    setAnsweredCurrent(true);
    if (ok) {
      setCorrectCount((c) => c + 1);
    } else {
      setWrongVocabs((prev) => [...prev, currentQuestion.vocab]);
    }
    speakEnglish(currentQuestion.vocab.word, 0.9);
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 >= questions.length) {
      setQuizFinished(true);
    } else {
      setQIndex((i) => i + 1);
      setSelectedChoice(null);
      setTypingInput('');
      setAnsweredCurrent(false);
      setIsCurrentCorrect(false);
      setShowHint(false);
    }
  };

  const accuracy =
    questions.length > 0
      ? Math.round((correctCount / questions.length) * 100)
      : 0;

  const saveCurrentQuizResult = useCallback(
    async (nameToSave: string) => {
      const trimmed = nameToSave.trim();
      if (!trimmed) return;
      const wrongWords =
        wrongVocabs.length > 0
          ? wrongVocabs.map((v) => v.word).join(', ')
          : '없음';
      const modeLabel =
        quizMode === 'en-to-ko'
          ? '뜻 4지선다'
          : quizMode === 'ko-to-en-choice'
          ? '영어 4지선다'
          : quizMode === 'listen-to-ko'
          ? '소리 듣고 뜻 맞추기'
          : quizMode === 'en-def-to-en'
          ? '영영풀이 퀴즈'
          : '스펠링 직접 입력';

      const hasWebhook = Boolean(vocabSet.googleSheetWebhookUrl?.trim());
      appendQuizRecord({
        id: `rec-${Date.now()}`,
        submittedAt: new Date().toISOString(),
        studentName: trimmed,
        setTitle: vocabSet.title,
        quizModeLabel: modeLabel,
        score: correctCount,
        total: questions.length,
        accuracy,
        wrongWords,
        syncedToSheet: hasWebhook,
      });
      setAutoSavedStudent(trimmed);

      if (hasWebhook) {
        setSubmittingSheet(true);
        const res = await submitVocabQuizToGoogleSheet(
          vocabSet.googleSheetWebhookUrl,
          {
            submittedAt: new Date().toISOString(),
            certificationStage: 'vocab_quiz',
            sessionLabel: `중요 단어 퀴즈 인증 (${modeLabel})`,
            classCode: vocabSet.classCode || 'VOCAB',
            studentName: trimmed,
            lessonTitle: vocabSet.title,
            heardCoreCount: masteredIds.size,
            totalCoreCount: vocabulary.length,
            videoProgressPercent:
              vocabulary.length > 0
                ? Math.round((masteredIds.size / vocabulary.length) * 100)
                : 0,
            quizScore: correctCount,
            quizTotal: questions.length,
            quizAccuracyPercent: accuracy,
            wrongQuizDetails: wrongWords,
            studentNote: `단어 퀴즈 (${modeLabel}) · 암기 체크 ${masteredIds.size}/${vocabulary.length}`,
          }
        );
        setSheetResult(res);
        setSubmittingSheet(false);
      }
    },
    [
      wrongVocabs,
      quizMode,
      vocabSet.googleSheetWebhookUrl,
      vocabSet.title,
      vocabSet.classCode,
      correctCount,
      questions.length,
      accuracy,
      masteredIds.size,
      vocabulary.length,
    ]
  );

  // Auto-save score immediately when quiz finishes if studentName is filled
  useEffect(() => {
    if (quizFinished && studentName.trim() && !savedRoundRef.current) {
      savedRoundRef.current = true;
      void saveCurrentQuizResult(studentName);
    }
  }, [quizFinished, studentName, saveCurrentQuizResult]);

  const handleSubmitVocabScore = async () => {
    if (!studentName.trim() || savedRoundRef.current) return;
    savedRoundRef.current = true;
    await saveCurrentQuizResult(studentName);
  };

  const handleCopyVocabSummary = async () => {
    const wrongWords =
      wrongVocabs.length > 0
        ? wrongVocabs.map((v) => v.word).join(', ')
        : '없음';
    const text = `[단어 퀴즈 마스터 결과]
- 이름: ${studentName.trim() || '(이름 미입력)'}
- 단어장: ${vocabSet.title}
- 점수: ${correctCount} / ${questions.length} (${accuracy}%)
- 틀린 단어: ${wrongWords}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Ignore
    }
  };

  if (vocabulary.length === 0) {
    return (
      <div className="max-w-3xl mx-auto my-16 p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
        <h2 className="text-2xl font-bold text-white">등록된 단어가 없습니다</h2>
        <p className="text-slate-400">
          [문장 입력 · 단어 추출]에서 학습할 영어 문장을 넣고 단어를 추출해 보세요.
        </p>
        {onGoToExtract && (
          <button
            type="button"
            onClick={onGoToExtract}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>문장 입력하러 가기</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
      {/* Top Banner & Mode Switcher */}
      <section className="rounded-3xl bg-slate-900/95 border border-emerald-500/30 p-5 md:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              핵심 어휘 {vocabulary.length}개 · 암기 완료{' '}
              {masteredIds.size}/{vocabulary.length}
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
              중요 단어 학습 & 단어 퀴즈
            </h1>
            <p className="text-xs md:text-sm text-slate-400">
              {vocabSet.title} 속 꼭 알아야 할 핵심 단어와 숙어를 먼저 익히고 퀴즈로 점검하세요!
            </p>
          </div>

          <div className="inline-flex p-1.5 rounded-2xl bg-slate-950 border border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setTab('study')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-sm transition ${
                tab === 'study'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>단어 암기장</span>
            </button>
            <button
              type="button"
              onClick={() => startQuiz(quizMode)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-sm transition ${
                tab === 'quiz'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>단어 퀴즈</span>
            </button>
          </div>
        </div>

        {/* Mastery Progress Bar */}
        <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300"
            style={{
              width: `${Math.round(
                (masteredIds.size / vocabulary.length) * 100
              )}%`,
            }}
          />
        </div>
      </section>

      {/* ==================== TAB 1: STUDY (FLASHCARDS / GRID) ==================== */}
      {tab === 'study' && (
        <div className="space-y-5">
          {/* Study Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => setStudyView('flashcard')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs md:text-sm font-bold transition ${
                  studyView === 'flashcard'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4" />
                플래시카드
              </button>
              <button
                type="button"
                onClick={() => setStudyView('grid')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs md:text-sm font-bold transition ${
                  studyView === 'grid'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Grid className="w-4 h-4" />
                전체 한눈에 보기
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setUnmasteredOnly((v) => !v);
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-bold border transition ${
                  unmasteredOnly
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {unmasteredOnly
                  ? `모르는 단어만 보는 중 (${studyList.length})`
                  : `모르는 단어만 보기 (${vocabulary.length - masteredIds.size})`}
              </button>

              <button
                type="button"
                onClick={() => startQuiz('en-to-ko')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
              >
                <span>바로 단어 퀴즈 도전</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {studyList.length === 0 ? (
            <div className="rounded-3xl bg-emerald-500/10 border border-emerald-400/40 p-10 text-center space-y-4">
              <div className="text-2xl font-extrabold text-emerald-300">
                🎉 모든 단어를 다 외웠어요!
              </div>
              <p className="text-slate-300">
                이제 단어 퀴즈로 실력을 테스트해 볼까요?
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setUnmasteredOnly(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm"
                >
                  전체 단어 다시 보기
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz('en-to-ko')}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
                >
                  단어 퀴즈 시작하기 →
                </button>
              </div>
            </div>
          ) : studyView === 'flashcard' && currentCard ? (
            <div className="space-y-5">
              {/* Large Interactive Flip & Swipe Flashcard */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (didSwipeRef.current) return;
                  setFlipped((f) => !f);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFlipped((f) => !f);
                  }
                }}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  if (e.pointerType === 'touch') return; // handled by touch events
                  handleSwipeStart(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === 'touch') return;
                  handleSwipeMove(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === 'touch') return;
                  handleSwipeEnd();
                }}
                onPointerCancel={handleSwipeEnd}
                onTouchStart={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  const t = e.touches[0];
                  if (t) handleSwipeStart(t.clientX, t.clientY);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  if (t) handleSwipeMove(t.clientX, t.clientY);
                }}
                onTouchEnd={handleSwipeEnd}
                onTouchCancel={handleSwipeEnd}
                style={{
                  transform:
                    dragOffset !== 0
                      ? `translateX(${dragOffset}px) rotate(${dragOffset * 0.03}deg)`
                      : undefined,
                  transition: isDragging
                    ? 'none'
                    : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease',
                }}
                className={`relative rounded-3xl border-2 p-7 md:p-12 min-h-[340px] flex flex-col justify-between cursor-grab active:cursor-grabbing shadow-2xl select-none touch-pan-y ${
                  flipped
                    ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/60 border-emerald-400/70'
                    : 'bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/50 border-sky-400/50 hover:border-sky-400'
                }`}
              >
                {dragOffset <= -35 && (
                  <div className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-extrabold">
                    다음 단어 →
                  </div>
                )}
                {dragOffset >= 35 && (
                  <div className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-extrabold">
                    ← 이전 단어
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-slate-950/80 border border-slate-700 text-xs font-mono font-bold text-slate-300">
                      {cardIndex + 1} / {studyList.length}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-sky-500/20 text-sky-200 text-xs font-extrabold">
                      {currentCard.partOfSpeech}
                    </span>
                    {masteredIds.has(currentCard.id) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-extrabold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        외웠어요
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(currentCard.word, 0.85);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>발음 듣기</span>
                  </button>
                </div>

                {/* Card Center Content */}
                <div className="my-6 text-center space-y-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(currentCard.word, 0.85);
                    }}
                    title="클릭하면 단어 발음을 들을 수 있습니다"
                    className="inline-flex items-center justify-center gap-2.5 text-4xl md:text-6xl font-extrabold text-white hover:text-sky-300 tracking-tight transition cursor-pointer"
                  >
                    <span>{currentCard.word}</span>
                  </button>
                  {currentCard.phonetic && (
                    <div className="text-base md:text-xl text-sky-300 font-medium">
                      {currentCard.phonetic}
                    </div>
                  )}

                  {flipped ? (
                    <div className="pt-4 space-y-4 border-t border-slate-800/80 max-w-2xl mx-auto">
                      <div className="text-2xl md:text-4xl font-extrabold text-emerald-300">
                        {currentCard.meaning}
                      </div>
                      {currentCard.example && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            speakEnglish(currentCard.example, 0.85);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              speakEnglish(currentCard.example, 0.85);
                            }
                          }}
                          title="클릭하면 예문 발음을 들을 수 있습니다"
                          className="rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-sky-400/60 p-4 text-left space-y-1.5 transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-amber-300">
                              📖 문장 속 실제 예문 (클릭 시 듣기)
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-sky-300 text-xs font-bold">
                              <Volume2 className="w-3.5 h-3.5" />
                              예문 듣기
                            </span>
                          </div>
                          <p className="text-base md:text-lg font-bold text-white">
                            “{currentCard.example}”
                          </p>
                          {currentCard.exampleKorean && (
                            <p className="text-sm text-slate-400">
                              {currentCard.exampleKorean}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : quizMode === 'en-def-to-en' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-xs md:text-sm font-bold text-rose-300">
                        영영풀이를 읽고 알맞은 영어 단어를 고르세요
                      </span>
                    </div>
                    {(() => {
                      const key = currentQuestion.vocab.word.trim().toLowerCase();
                      const defText =
                        currentQuestion.vocab.englishDefinition?.trim() ||
                        definitionCache[key] ||
                        '';
                      return (
                        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-5 space-y-2.5">
                          {loadingDef && !defText ? (
                            <p className="text-sm text-slate-400">
                              영영풀이를 불러오는 중...
                            </p>
                          ) : (
                            <>
                              <p className="text-lg md:text-2xl font-bold text-white leading-relaxed">
                                “{defText}”
                              </p>
                              {defText && (
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(defText, 0.88)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold transition"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  영영풀이 듣기
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {currentQuestion.blankedExample && (
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 text-xs md:text-base font-semibold text-slate-300">
                        예문: “{currentQuestion.blankedExample}”
                      </div>
                    )}

                    {!showHint ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        한국어 뜻 힌트 보기
                      </button>
                    ) : (
                      <div className="text-lg md:text-xl font-extrabold text-emerald-300">
                        뜻 힌트: {currentQuestion.vocab.meaning}
                      </div>
                    )}
                  </div>
                ) : (
                    <p className="pt-4 text-sm md:text-base text-slate-400">
                      👆 카드를 클릭하면 뜻과 문장 속 실제 예문이 나타납니다 (단어 클릭 시 발음 재생)
                    </p>
                  )}
                </div>

                <div className="text-center text-xs text-slate-500">
                  {flipped
                    ? '좌우 스와이프: 이전/다음 단어 · 클릭: 앞면으로'
                    : '좌우 스와이프: 이전/다음 단어 · 클릭: 뜻 보기'}
                </div>
              </div>

              {/* Flashcard Navigation & Mastery Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goToPrevCard}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                  이전 단어
                </button>

                <button
                  type="button"
                  onClick={() => toggleMastered(currentCard.id)}
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-extrabold text-sm md:text-base border-2 transition ${
                    masteredIds.has(currentCard.id)
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>
                    {masteredIds.has(currentCard.id)
                      ? '✓ 외웠어요 (클릭 시 해제)'
                      : '이 단어 외웠어요 체크'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={goToNextCard}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm transition"
                >
                  다음 단어
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            /* Grid View */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {studyList.map((item, idx) => {
                const mastered = masteredIds.has(item.id);
                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl bg-slate-900/95 border-2 p-5 space-y-3 transition ${
                      mastered
                        ? 'border-emerald-400/50 bg-emerald-500/[0.04]'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-mono text-slate-500">
                            #{idx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-xs font-bold">
                            {item.partOfSpeech}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakEnglish(item.word, 0.85)}
                          title="클릭하면 단어 발음을 들을 수 있습니다"
                          className="text-left text-2xl font-extrabold text-white hover:text-sky-300 transition cursor-pointer"
                        >
                          {item.word}
                        </button>
                        {item.phonetic && (
                          <div className="text-xs text-slate-400 mt-0.5">
                            {item.phonetic}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakEnglish(item.word, 0.85)}
                          className="p-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 transition"
                          title="단어 발음 듣기"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMastered(item.id)}
                          className={`p-2 rounded-xl border transition ${
                            mastered
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-emerald-300'
                          }`}
                          title="암기 완료 체크"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="text-lg font-extrabold text-emerald-300">
                      {item.meaning}
                    </div>

                    {item.example && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.example, 0.85)}
                        title="클릭하면 예문 발음을 들을 수 있습니다"
                        className="w-full text-left rounded-xl bg-slate-950 border border-slate-800 hover:border-sky-400/60 p-3 space-y-1 transition cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-slate-100">
                          “{item.example}”
                        </p>
                        {item.exampleKorean && (
                          <p className="text-xs text-slate-400">
                            {item.exampleKorean}
                          </p>
                        )}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: VOCAB QUIZ ==================== */}
      {tab === 'quiz' && (
        <div className="space-y-5">
          {/* Student Name Bar (for instant auto-save on completion) */}
          <div className="rounded-2xl bg-slate-900/95 border border-sky-500/30 p-3.5 md:px-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-sky-400" />
              </div>
              <div>
                <div className="text-xs md:text-sm font-extrabold text-white">
                  응시자 이름 입력 (점수 자동 저장)
                </div>
                <div className="text-[11px] text-slate-400">
                  이름을 넣고 퀴즈를 풀면 완료 즉시 성적 데이터에 자동 기록됩니다.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="학생 이름 입력..."
                className="rounded-xl bg-slate-950 border border-slate-700 focus:border-sky-400 px-3.5 py-2 text-sm font-bold text-white outline-none w-44 md:w-52"
              />
              {studentName.trim() && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-extrabold">
                  ✓ {studentName.trim()}
                </span>
              )}
            </div>
          </div>

          {/* Quiz Type Switcher */}
          <div className="rounded-2xl bg-slate-900/95 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startQuiz('en-to-ko')}
                className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-extrabold transition ${
                  quizMode === 'en-to-ko'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                뜻 맞추기 (4지선다)
              </button>
              <button
                type="button"
                onClick={() => startQuiz('ko-to-en-choice')}
                className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-extrabold transition ${
                  quizMode === 'ko-to-en-choice'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                영어 단어 맞추기 (4지선다)
              </button>
              <button
                type="button"
                onClick={() => startQuiz('listen-to-ko')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs md:text-sm font-extrabold transition ${
                  quizMode === 'listen-to-ko'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Headphones className="w-4 h-4" />
                소리 듣고 뜻 맞추기
              </button>
              <button
                type="button"
                onClick={() => startQuiz('en-def-to-en')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs md:text-sm font-extrabold transition ${
                  quizMode === 'en-def-to-en'
                    ? 'bg-rose-400 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <BookText className="w-4 h-4" />
                영영풀이 퀴즈
              </button>
              <button
                type="button"
                onClick={() => startQuiz('ko-to-en-typing')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs md:text-sm font-extrabold transition ${
                  quizMode === 'ko-to-en-typing'
                    ? 'bg-violet-500 text-white shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Keyboard className="w-4 h-4" />
                스펠링 직접 입력
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {quizReadyVocab.length > 10 && (
                <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => startQuiz(quizMode, undefined, '10')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                      quizCountOption === '10'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    10문항 빠르게
                  </button>
                  <button
                    type="button"
                    onClick={() => startQuiz(quizMode, undefined, 'all')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                      quizCountOption === 'all'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    전체 {quizReadyVocab.length}문항
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => startQuiz(quizMode)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition"
              >
                <Shuffle className="w-3.5 h-3.5 text-sky-400" />
                새로 섞기
              </button>
            </div>
          </div>

          {!quizFinished && currentQuestion ? (
            <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-6 md:p-8 space-y-6 shadow-2xl">
              {/* Progress Header */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs md:text-sm font-bold">
                  <span className="text-amber-300">
                    단어 퀴즈 {qIndex + 1} / {questions.length}
                  </span>
                  <span className="text-emerald-300 font-mono">
                    현재 정답 {correctCount}개
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{
                      width: `${Math.round(
                        ((qIndex + (answeredCurrent ? 1 : 0)) /
                          questions.length) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Question Prompt */}
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-6 md:p-8 text-center space-y-4">
                <div className="flex items-center justify-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-slate-800 text-sky-300 text-xs font-extrabold">
                    {currentQuestion.vocab.partOfSpeech}
                  </span>
                  {quizMode === 'en-to-ko' && (
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(currentQuestion.vocab.word, 0.85)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-xs font-bold transition"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      발음 듣기
                    </button>
                  )}
                </div>

                {quizMode === 'en-to-ko' ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(currentQuestion.vocab.word, 0.85)
                      }
                      title="클릭하면 단어 발음을 들을 수 있습니다"
                      className="text-4xl md:text-5xl font-extrabold text-white hover:text-sky-300 tracking-tight transition cursor-pointer"
                    >
                      {currentQuestion.vocab.word}
                    </button>
                    {currentQuestion.vocab.phonetic && (
                      <div className="text-sm md:text-base text-slate-400">
                        {currentQuestion.vocab.phonetic}
                      </div>
                    )}
                    {!showHint && currentQuestion.vocab.example ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        문장 예문 힌트 보기
                      </button>
                    ) : (
                      currentQuestion.vocab.example && (
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(currentQuestion.vocab.example, 0.85)
                          }
                          title="클릭하면 예문 발음을 들을 수 있습니다"
                          className="block mx-auto text-sm md:text-base text-amber-200/90 hover:text-sky-300 italic transition cursor-pointer"
                        >
                          “{currentQuestion.vocab.example}”
                        </button>
                      )
                    )}
                  </>
                ) : quizMode === 'listen-to-ko' ? (
                  <div className="space-y-4">
                    <p className="text-sm md:text-base font-bold text-slate-300">
                      영어 발음을 듣고 알맞은 한국어 뜻을 고르세요
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(currentQuestion.vocab.word, 0.85)
                        }
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-base md:text-lg transition shadow-lg"
                      >
                        <Volume2 className="w-5 h-5" />
                        <span>발음 다시 듣기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(currentQuestion.vocab.word, 0.65)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold text-xs md:text-sm border border-slate-700 transition"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>천천히 듣기</span>
                      </button>
                    </div>
                    {!showHint ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        영어 단어 스펠링 힌트 보기
                      </button>
                    ) : (
                      <div className="text-2xl md:text-3xl font-extrabold text-sky-300">
                        {currentQuestion.vocab.word}
                      </div>
                    )}
                  </div>
                ) : quizMode === 'en-def-to-en' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-xs md:text-sm font-bold text-rose-300">
                        영영풀이를 읽고 알맞은 영어 단어를 고르세요
                      </span>
                    </div>
                    {(() => {
                      const key = currentQuestion.vocab.word.trim().toLowerCase();
                      const defText =
                        currentQuestion.vocab.englishDefinition?.trim() ||
                        definitionCache[key] ||
                        '';
                      return (
                        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-5 space-y-2.5">
                          {loadingDef && !defText ? (
                            <p className="text-sm text-slate-400">
                              영영풀이를 불러오는 중...
                            </p>
                          ) : (
                            <>
                              <p className="text-lg md:text-2xl font-bold text-white leading-relaxed">
                                “{defText}”
                              </p>
                              {defText && (
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(defText, 0.88)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold transition"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  영영풀이 듣기
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {currentQuestion.blankedExample && (
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 text-xs md:text-base font-semibold text-slate-300">
                        예문: “{currentQuestion.blankedExample}”
                      </div>
                    )}

                    {!showHint ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        한국어 뜻 힌트 보기
                      </button>
                    ) : (
                      <div className="text-lg md:text-xl font-extrabold text-emerald-300">
                        뜻 힌트: {currentQuestion.vocab.meaning}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="text-2xl md:text-4xl font-extrabold text-emerald-300">
                      {currentQuestion.vocab.meaning}
                    </div>
                    {currentQuestion.blankedExample && (
                      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 text-sm md:text-lg font-bold text-slate-200">
                        “{currentQuestion.blankedExample}”
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Answer Input Area */}
              {quizMode === 'ko-to-en-typing' ? (
                <form onSubmit={handleSubmitTyping} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      disabled={answeredCurrent}
                      value={typingInput}
                      onChange={(e) => setTypingInput(e.target.value)}
                      placeholder="영어 단어 또는 숙어를 입력하세요..."
                      autoFocus
                      className="flex-1 rounded-2xl bg-slate-950 border-2 border-slate-700 focus:border-violet-400 px-5 py-4 text-lg md:text-xl font-bold text-white outline-none disabled:opacity-70"
                    />
                    {!answeredCurrent && (
                      <button
                        type="submit"
                        disabled={!typingInput.trim()}
                        className="px-6 py-4 rounded-2xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-white font-extrabold text-base transition"
                      >
                        정답 확인
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {currentQuestion.options.map((opt, idx) => {
                    const isSelected = selectedChoice === opt;
                    const isCorrectOpt = opt === currentQuestion.correctAnswer;

                    let style =
                      'bg-slate-950 border-slate-800 text-slate-100 hover:border-sky-400 hover:bg-slate-800/80';
                    if (answeredCurrent) {
                      if (isCorrectOpt) {
                        style =
                          'bg-emerald-500/20 border-emerald-400 text-emerald-100 shadow-lg';
                      } else if (isSelected && !isCorrectOpt) {
                        style = 'bg-rose-500/20 border-rose-400 text-rose-200';
                      } else {
                        style =
                          'bg-slate-950/50 border-slate-800/60 text-slate-500';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answeredCurrent}
                        onClick={() => handleSelectOption(opt)}
                        className={`flex items-center justify-between gap-3 p-4 md:p-5 rounded-2xl border-2 text-left font-bold text-base md:text-xl transition ${style}`}
                      >
                        <span>{opt}</span>
                        {answeredCurrent && isCorrectOpt && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        )}
                        {answeredCurrent && isSelected && !isCorrectOpt && (
                          <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Feedback & Next Button */}
              {answeredCurrent && (
                <div
                  className={`rounded-2xl p-4 md:p-5 border flex flex-wrap items-center justify-between gap-4 ${
                    isCurrentCorrect
                      ? 'bg-emerald-500/10 border-emerald-400/40'
                      : 'bg-rose-500/10 border-rose-400/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div
                      className={`font-extrabold text-base md:text-lg ${
                        isCurrentCorrect ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isCurrentCorrect
                        ? '🎉 정답입니다!'
                        : `✗ 아쉽네요! 정답은 "${currentQuestion.correctAnswer}"입니다.`}
                    </div>
                    <p className="text-xs md:text-sm text-slate-300">
                      {currentQuestion.vocab.word} ={' '}
                      {currentQuestion.vocab.meaning}
                      {currentQuestion.vocab.exampleKorean
                        ? ` (${currentQuestion.vocab.exampleKorean})`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm md:text-base transition"
                  >
                    <span>
                      {qIndex + 1 >= questions.length
                        ? '결과 보기'
                        : '다음 문제'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Quiz Finished Summary + Wrong Words Retry + Google Sheets Cert */
            <div className="rounded-3xl bg-slate-900/95 border border-emerald-400/40 p-6 md:p-8 space-y-6 shadow-2xl">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center mx-auto shadow-lg">
                  <Trophy className="w-9 h-9" />
                </div>
                <h2 className="text-2xl md:text-3xl font-extrabold text-white">
                  단어 퀴즈 완료! {correctCount} / {questions.length} ({accuracy}%)
                </h2>
                <p className="text-sm md:text-base text-slate-300">
                  {accuracy === 100
                    ? '완벽해요! 문장 속 핵심 단어를 완전히 마스터했어요!'
                    : accuracy >= 80
                    ? '아주 잘했어요! 틀린 단어만 한 번 더 복습해 볼까요?'
                    : '좋아요! 틀린 단어를 다시 시험 보며 완전히 내 것으로 만들어요!'}
                </p>
              </div>

              {/* Wrong Words Review List */}
              {wrongVocabs.length > 0 && (
                <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-4 md:p-5 space-y-3">
                  <div className="text-sm font-extrabold text-rose-300">
                    📌 꼭 복습할 틀린 단어 ({wrongVocabs.length}개)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {wrongVocabs.map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-extrabold text-white">
                            {v.word}
                          </div>
                          <div className="text-xs text-emerald-300">
                            {v.meaning}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakEnglish(v.word, 0.85)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Retry Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                {wrongVocabs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => startQuiz(quizMode, wrongVocabs)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-sm transition shadow"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>틀린 단어만 다시 시험 ({wrongVocabs.length}개)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startQuiz(quizMode)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-700 transition"
                >
                  <Shuffle className="w-4 h-4 text-sky-400" />
                  <span>전체 다시 도전</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentName('');
                    startQuiz(quizMode);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm transition shadow"
                >
                  <User className="w-4 h-4" />
                  <span>다음 학생 테스트하기</span>
                </button>
              </div>

              {/* Auto-Save Status & Optional Name Entry */}
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 md:p-5 space-y-3">
                {autoSavedStudent ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-extrabold text-emerald-300">
                        ✓ {autoSavedStudent} 학생의 점수 ({correctCount}/{questions.length}, {accuracy}%)가 데이터로 자동 저장되었습니다!
                      </div>
                      {sheetResult && (
                        <p className="text-xs font-bold text-sky-300">
                          ✓ {sheetResult.message}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyVocabSummary}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs md:text-sm border border-slate-700 transition"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" />
                          <span>복사됨!</span>
                        </>
                      ) : quizMode === 'en-def-to-en' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-xs md:text-sm font-bold text-rose-300">
                        영영풀이를 읽고 알맞은 영어 단어를 고르세요
                      </span>
                    </div>
                    {(() => {
                      const key = currentQuestion.vocab.word.trim().toLowerCase();
                      const defText =
                        currentQuestion.vocab.englishDefinition?.trim() ||
                        definitionCache[key] ||
                        '';
                      return (
                        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-5 space-y-2.5">
                          {loadingDef && !defText ? (
                            <p className="text-sm text-slate-400">
                              영영풀이를 불러오는 중...
                            </p>
                          ) : (
                            <>
                              <p className="text-lg md:text-2xl font-bold text-white leading-relaxed">
                                “{defText}”
                              </p>
                              {defText && (
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(defText, 0.88)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold transition"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  영영풀이 듣기
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {currentQuestion.blankedExample && (
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 text-xs md:text-base font-semibold text-slate-300">
                        예문: “{currentQuestion.blankedExample}”
                      </div>
                    )}

                    {!showHint ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        한국어 뜻 힌트 보기
                      </button>
                    ) : (
                      <div className="text-lg md:text-xl font-extrabold text-emerald-300">
                        뜻 힌트: {currentQuestion.vocab.meaning}
                      </div>
                    )}
                  </div>
                ) : (
                        <>
                          <ClipboardCopy className="w-4 h-4 text-sky-400" />
                          <span>결과 요약 복사</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : quizMode === 'en-def-to-en' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-xs md:text-sm font-bold text-rose-300">
                        영영풀이를 읽고 알맞은 영어 단어를 고르세요
                      </span>
                    </div>
                    {(() => {
                      const key = currentQuestion.vocab.word.trim().toLowerCase();
                      const defText =
                        currentQuestion.vocab.englishDefinition?.trim() ||
                        definitionCache[key] ||
                        '';
                      return (
                        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-5 space-y-2.5">
                          {loadingDef && !defText ? (
                            <p className="text-sm text-slate-400">
                              영영풀이를 불러오는 중...
                            </p>
                          ) : (
                            <>
                              <p className="text-lg md:text-2xl font-bold text-white leading-relaxed">
                                “{defText}”
                              </p>
                              {defText && (
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(defText, 0.88)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold transition"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  영영풀이 듣기
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {currentQuestion.blankedExample && (
                      <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 text-xs md:text-base font-semibold text-slate-300">
                        예문: “{currentQuestion.blankedExample}”
                      </div>
                    )}

                    {!showHint ? (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-300 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        한국어 뜻 힌트 보기
                      </button>
                    ) : (
                      <div className="text-lg md:text-xl font-extrabold text-emerald-300">
                        뜻 힌트: {currentQuestion.vocab.meaning}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="text-xs md:text-sm font-extrabold text-amber-300">
                      이름을 입력하면 점수가 성적 데이터에 바로 저장됩니다
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-2 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5">
                        <User className="w-4 h-4 text-sky-400" />
                        <input
                          type="text"
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="학생 이름 입력"
                          className="bg-transparent text-sm font-bold text-white outline-none w-36"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!studentName.trim() || submittingSheet}
                        onClick={handleSubmitVocabScore}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm transition"
                      >
                        <Send className="w-4 h-4" />
                        <span>
                          {submittingSheet ? '저장 중...' : '이름으로 데이터 저장하기'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyVocabSummary}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs md:text-sm border border-slate-700 transition"
                      >
                        {copiedSummary ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            <span>복사됨!</span>
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="w-4 h-4 text-sky-400" />
                            <span>결과 요약 복사</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
