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
  Star,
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
import { appendQuizRecord, markQuizRecordSynced } from '../../utils/quizRecords';
import {
  addStudyStamp,
  loadStudyStamps,
  type StudyStamp,
} from '../../utils/stampStorage';
import { StampBoard } from './StampBoard';

interface VocabModeProps {
  vocabSet: VocabSetData;
  onGoToExtract?: () => void;
}

type VocabTab = 'study' | 'quiz' | 'stamps';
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

function getQuizModeLabel(mode: QuizMode): string {
  switch (mode) {
    case 'en-to-ko':
      return '뜻 4지선다';
    case 'ko-to-en-choice':
      return '영어 4지선다';
    case 'listen-to-ko':
      return '소리 듣고 뜻 맞추기';
    case 'en-def-to-en':
      return '영영풀이 퀴즈';
    default:
      return '스펠링 직접 입력';
  }
}

/** Ignore differences that are not spelling mistakes: phone-style quotes, "~" slots, spacing. */
function normalizeTypedAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201B\u0060\u00B4\u02BC]/g, "'")
    .replace(/[~\u223C\u301C\uFF5E\u2026]|\.{3}/g, ' ')
    .replace(/[.!?]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const DEFINITION_FALLBACK =
  'Choose the word or expression that best completes the sentence below.';

const DICTIONARY_POS: Record<string, string> = {
  명사: 'noun',
  동사: 'verb',
  형용사: 'adjective',
  부사: 'adverb',
};

/** First (most common) dictionary sense with the same part of speech as the word list. */
function pickDictionaryDefinition(data: unknown, partOfSpeech: string): string {
  const pos = DICTIONARY_POS[partOfSpeech.trim()];
  if (!pos || !Array.isArray(data)) return '';
  for (const entry of data as Array<{
    meanings?: Array<{
      partOfSpeech?: string;
      definitions?: Array<{ definition?: string }>;
    }>;
  }>) {
    for (const m of entry.meanings ?? []) {
      if (m.partOfSpeech !== pos) continue;
      for (const d of m.definitions ?? []) {
        const cleaned = (d.definition ?? '').replace(/\s*\([^)]*\)/g, '').trim();
        if (cleaned.split(/\s+/).length >= 3) return cleaned;
      }
    }
  }
  return '';
}

const STUDENT_NAME_KEY = 'vqms_student_name';

function loadRememberedName(): string {
  try {
    return localStorage.getItem(STUDENT_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

/** "홍 길동 " and "홍길동" must be recorded as the same student. */
function cleanStudentName(name: string): string {
  const collapsed = name.trim().replace(/\s+/g, ' ');
  return /[가-힣]/.test(collapsed) ? collapsed.replace(/ /g, '') : collapsed;
}

/** Needs two finished letters; "ㅇㅇ", "ㅋㅋ" or a half-typed "홍ㄱ" is not a name. */
function isValidStudentName(name: string): boolean {
  const cleaned = cleanStudentName(name);
  return !/[ㄱ-ㅎㅏ-ㅣ]/.test(cleaned) && /[가-힣]{2}|[A-Za-z]{2}/.test(cleaned);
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
  const [flipped, setFlipped] = useState(true);

  // Swipe / drag state for flashcard
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragOffsetRef = useRef(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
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
      setFlipped(true);
    }
  }, [studyList.length, cardIndex]);

  const currentCard = studyList[cardIndex] ?? null;

  const goToPrevCard = useCallback(() => {
    if (studyList.length === 0) return;
    setFlipped(true);
    setCardIndex((i) => (i - 1 + studyList.length) % studyList.length);
  }, [studyList.length]);

  const goToNextCard = useCallback(() => {
    if (studyList.length === 0) return;
    setFlipped(true);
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
    swipeStartRef.current = { x: clientX, y: clientY, time: Date.now() };
    dragOffsetRef.current = 0;
    didSwipeRef.current = false;
    setIsDragging(true);
  };

  const handleSwipeMove = (clientX: number, clientY: number) => {
    if (!swipeStartRef.current) return;
    const dx = clientX - swipeStartRef.current.x;
    const dy = clientY - swipeStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) {
      didSwipeRef.current = true;
      const clamped = Math.max(-160, Math.min(160, dx));
      dragOffsetRef.current = clamped;
      setDragOffset(clamped);
    }
  };

  const handleSwipeEnd = () => {
    if (!swipeStartRef.current) return;
    const dx = dragOffsetRef.current;
    const elapsed = Math.max(1, Date.now() - swipeStartRef.current.time);
    const velocity = Math.abs(dx) / elapsed; // px per ms
    const isFastFlick = velocity > 0.25 && Math.abs(dx) >= 18;
    const threshold = 28;

    if (dx <= -threshold || (isFastFlick && dx < 0)) {
      goToNextCard();
    } else if (dx >= threshold || (isFastFlick && dx > 0)) {
      goToPrevCard();
    }

    swipeStartRef.current = null;
    dragOffsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);
    window.setTimeout(() => {
      didSwipeRef.current = false;
    }, 80);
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
  // Student links: no question is shown until the student confirms a name.
  const requiresName = !onGoToExtract;
  const [nameConfirmed, setNameConfirmed] = useState(false);
  const [nameDraft, setNameDraft] = useState(() =>
    requiresName ? loadRememberedName() : ''
  );
  const [isReturningName, setIsReturningName] = useState(() =>
    isValidStudentName(nameDraft)
  );
  const nameGateOpen = requiresName && !nameConfirmed;

  const confirmStudentName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidStudentName(nameDraft)) return;
    const cleaned = cleanStudentName(nameDraft);
    setStudentName(cleaned);
    setNameDraft(cleaned);
    setNameConfirmed(true);
    try {
      localStorage.setItem(STUDENT_NAME_KEY, cleaned);
    } catch {
      // Ignore
    }
  };

  const askForAnotherName = () => {
    setNameDraft('');
    setIsReturningName(false);
    setNameConfirmed(false);
  };
  const [submittingSheet, setSubmittingSheet] = useState(false);
  const [sheetResult, setSheetResult] = useState<SubmitResult | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [autoSavedStudent, setAutoSavedStudent] = useState<string | null>(null);
  const savedRoundRef = useRef(false);
  const roundRef = useRef(0);
  const resendRef = useRef<(() => Promise<void>) | null>(null);
  const stampedRoundRef = useRef(false);
  const [stamps, setStamps] = useState<StudyStamp[]>(() => loadStudyStamps());
  const [justEarnedStamp, setJustEarnedStamp] = useState<StudyStamp | null>(null);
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
    roundRef.current += 1;
    resendRef.current = null;
    setSubmittingSheet(false);
    setSheetResult(null);
    setAutoSavedStudent(null);
    savedRoundRef.current = false;
    stampedRoundRef.current = false;
    setJustEarnedStamp(null);
    setTab('quiz');
  };

  const currentQuestion = questions[qIndex] ?? null;

  // Coming back from another tab continues the round instead of wiping it.
  const quizInProgress = !quizFinished && (qIndex > 0 || answeredCurrent);
  const resumeOrStartQuiz = (modeIfNew: QuizMode) => {
    if (quizInProgress) setTab('quiz');
    else startQuiz(modeIfNew);
  };

  // Auto-play audio when a listening quiz question appears
  useEffect(() => {
    if (
      tab !== 'quiz' ||
      quizMode !== 'listen-to-ko' ||
      nameGateOpen ||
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
  }, [tab, quizMode, qIndex, quizFinished, answeredCurrent, currentQuestion, nameGateOpen]);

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

    const remember = (text: string) =>
      setDefinitionCache((prev) => ({ ...prev, [key]: text }));

    // 2. Idioms and phrases: a dictionary entry for one of the words would mislead
    if (/[\s~]/.test(key)) {
      remember(DEFINITION_FALLBACK);
      return;
    }

    // 3. Single words: dictionaryapi.dev, matching the part of speech in the word list
    let cancelled = false;
    setLoadingDef(true);
    fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const def = pickDictionaryDefinition(data, vocab.partOfSpeech);
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        remember(
          def
            ? def.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '_____')
            : DEFINITION_FALLBACK
        );
      })
      .catch(() => {
        if (cancelled) return;
        remember(DEFINITION_FALLBACK);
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
    const ok =
      normalizeTypedAnswer(typingInput) ===
      normalizeTypedAnswer(currentQuestion.correctAnswer);
    setIsCurrentCorrect(ok);
    setAnsweredCurrent(true);
    if (ok) {
      setCorrectCount((c) => c + 1);
    } else {
      setWrongVocabs((prev) => [...prev, currentQuestion.vocab]);
    }
    speakEnglish(currentQuestion.vocab.word, 0.9);
  };

  const handleNextQuestion = useCallback(() => {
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
  }, [qIndex, questions.length]);

  // Press Enter to jump to next question after answering
  useEffect(() => {
    if (tab !== 'quiz' || !answeredCurrent || quizFinished || nameGateOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, answeredCurrent, quizFinished, handleNextQuestion, nameGateOpen]);

  const accuracy =
    questions.length > 0
      ? Math.round((correctCount / questions.length) * 100)
      : 0;

  const saveCurrentQuizResult = async (nameToSave: string) => {
    const trimmed = nameToSave.trim();
    if (!trimmed) return;
    const round = roundRef.current;
    const submittedAt = new Date().toISOString();
    const recordId = `rec-${Date.now()}`;
    const wrongWords =
      wrongVocabs.length > 0
        ? wrongVocabs.map((v) => v.word).join(', ')
        : '없음';
    const modeLabel = getQuizModeLabel(quizMode);

    // Keep a local copy first; it is marked as synced only after the sheet confirms.
    appendQuizRecord({
      id: recordId,
      submittedAt,
      studentName: trimmed,
      setTitle: vocabSet.title,
      quizModeLabel: modeLabel,
      score: correctCount,
      total: questions.length,
      accuracy,
      wrongWords,
      syncedToSheet: false,
    });
    setAutoSavedStudent(trimmed);

    const send = async () => {
      setSubmittingSheet(true);
      const res = await submitVocabQuizToGoogleSheet(
        vocabSet.googleSheetWebhookUrl,
        {
          submittedAt,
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
      if (res.ok && res.mode === 'google-sheet') markQuizRecordSynced(recordId);
      // The student may already have started another round.
      if (round !== roundRef.current) return;
      setSheetResult(res);
      setSubmittingSheet(false);
    };
    resendRef.current = send;
    await send();
  };

  // Auto-save only when the name was already filled in at the moment the quiz finished.
  // A name typed afterwards is saved with the button, so it is never cut off mid-typing.
  const finishHandledRef = useRef(false);
  useEffect(() => {
    if (!quizFinished) {
      finishHandledRef.current = false;
      return;
    }
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    if (studentName.trim() && !savedRoundRef.current) {
      savedRoundRef.current = true;
      void saveCurrentQuizResult(studentName);
    }
  });

  // Auto-award a study stamp once per completed quiz round
  useEffect(() => {
    if (quizFinished && questions.length > 0 && !stampedRoundRef.current) {
      stampedRoundRef.current = true;
      const modeLabel = getQuizModeLabel(quizMode);
      const { stamp, allStamps } = addStudyStamp({
        studentName: studentName.trim() || '학생',
        setTitle: vocabSet.title,
        quizModeLabel: modeLabel,
        score: correctCount,
        total: questions.length,
        accuracy,
      });
      setStamps(allStamps);
      setJustEarnedStamp(stamp);
    }
  }, [
    quizFinished,
    questions.length,
    quizMode,
    studentName,
    vocabSet.title,
    correctCount,
    accuracy,
  ]);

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
    <div
      className={`max-w-5xl mx-auto px-4 md:px-8 ${
        tab === 'quiz' ? 'py-3 md:py-4 space-y-3' : 'py-6 md:py-8 space-y-6'
      }`}
    >
      {/* Top Banner & Mode Switcher (compact in quiz mode so everything fits on 1 screen) */}
      <section
        className={`rounded-3xl bg-slate-900/95 border border-emerald-500/30 shadow-xl ${
          tab === 'quiz' ? 'p-3.5 md:px-5 space-y-0' : 'p-5 md:p-6 space-y-4'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            {tab === 'study' ? (
              <>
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
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg md:text-xl font-extrabold text-white tracking-tight">
                  단어 퀴즈
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
                  {vocabSet.title} · {vocabulary.length}개
                </span>
              </div>
            )}
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-slate-950 border border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setTab('study')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm transition ${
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
              onClick={() => setTab('quiz')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm transition ${
                tab === 'quiz'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>단어 퀴즈</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('stamps')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm transition ${
                tab === 'stamps'
                  ? 'bg-sky-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Star className="w-4 h-4 fill-current" />
              <span>스탬프 판</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono ${
                  tab === 'stamps'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-amber-400/20 text-amber-300'
                }`}
              >
                {stamps.length}
              </span>
            </button>
          </div>
        </div>

        {/* Mastery Progress Bar (shown in study mode) */}
        {tab === 'study' && (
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
        )}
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
                  setFlipped(true);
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
                onClick={() => resumeOrStartQuiz('en-to-ko')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
              >
                <span>
                  {quizInProgress
                    ? `풀던 퀴즈 이어서 (${qIndex + 1}/${questions.length})`
                    : '바로 단어 퀴즈 도전'}
                </span>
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
                  onClick={() => resumeOrStartQuiz('en-to-ko')}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
                >
                  단어 퀴즈 시작하기 →
                </button>
              </div>
            </div>
          ) : studyView === 'flashcard' && currentCard ? (
            <div className="space-y-5">
              {/* Large Interactive Flip & Swipe Flashcard + Left/Right Tap Buttons */}
              <div className="relative overflow-hidden rounded-3xl">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrevCard();
                  }}
                  aria-label="이전 단어"
                  title="이전 단어"
                  className="absolute left-2 md:left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-14 md:w-12 md:h-20 rounded-2xl bg-slate-950/75 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white flex items-center justify-center transition shadow-lg active:scale-95"
                >
                  <ChevronLeft className="w-6 h-6 md:w-7 md:h-7" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNextCard();
                  }}
                  aria-label="다음 단어"
                  title="다음 단어"
                  className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-14 md:w-12 md:h-20 rounded-2xl bg-slate-950/75 hover:bg-sky-500 border border-slate-700/80 hover:border-sky-400 text-slate-200 hover:text-slate-950 flex items-center justify-center transition shadow-lg active:scale-95"
                >
                  <ChevronRight className="w-6 h-6 md:w-7 md:h-7" />
                </button>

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
                    if (e.pointerType === 'touch') return;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore
                    }
                    handleSwipeStart(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'touch') return;
                    handleSwipeMove(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (e.pointerType === 'touch') return;
                    try {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    } catch {
                      // Ignore
                    }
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
                        ? `translateX(${dragOffset}px) rotate(${dragOffset * 0.025}deg)`
                        : undefined,
                    transition: isDragging
                      ? 'none'
                      : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease',
                  }}
                  className={`relative rounded-3xl border-2 px-14 md:px-20 py-7 md:py-12 min-h-[340px] flex flex-col justify-between cursor-grab active:cursor-grabbing shadow-2xl select-none touch-pan-y ${
                    flipped
                      ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/60 border-emerald-400/70'
                      : 'bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/50 border-sky-400/50 hover:border-sky-400'
                  }`}
                >
                  {dragOffset <= -24 && (
                    <div className="pointer-events-none absolute right-14 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-extrabold">
                      다음 단어 →
                    </div>
                  )}
                  {dragOffset >= 24 && (
                    <div className="pointer-events-none absolute left-14 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-extrabold">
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
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            speakEnglish(currentCard.example, 0.85);
                          }}
                          title="클릭하면 예문 발음을 들을 수 있습니다"
                          className="w-full rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-sky-400/60 active:scale-[0.99] p-4 text-left space-y-1.5 transition cursor-pointer"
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
                        </button>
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
                    ? '좌우 ‹ › 버튼 또는 스와이프: 이전/다음 단어 · 클릭: 뜻 가리기'
                    : '좌우 ‹ › 버튼 또는 스와이프: 이전/다음 단어 · 클릭: 뜻 보기'}
                </div>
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
      {tab === 'quiz' && nameGateOpen && (
        <form
          onSubmit={confirmStudentName}
          className="rounded-3xl bg-slate-900/95 border-2 border-amber-400/60 p-6 md:p-8 space-y-5 text-center shadow-2xl"
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center mx-auto">
            <User className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl md:text-3xl font-extrabold text-white">
              {isReturningName ? '이 이름이 맞나요?' : '이름을 먼저 써 주세요'}
            </h2>
            <p className="text-sm md:text-base text-slate-300">
              {isReturningName
                ? '내 이름이 아니면 지우고 다시 써 주세요.'
                : '이름을 써야 퀴즈가 시작되고 점수가 저장돼요.'}
            </p>
          </div>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => {
              setNameDraft(e.target.value);
              setIsReturningName(false);
            }}
            placeholder="예: 홍길동"
            aria-label="학생 이름"
            autoComplete="off"
            maxLength={20}
            className="block w-full max-w-sm mx-auto rounded-2xl bg-slate-950 border-2 border-slate-700 focus:border-amber-400 px-4 py-3.5 text-center text-xl font-extrabold text-white outline-none"
          />
          <button
            type="submit"
            disabled={!isValidStudentName(nameDraft)}
            className="block w-full max-w-sm mx-auto px-5 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-extrabold text-base md:text-lg transition"
          >
            {isValidStudentName(nameDraft)
              ? `${cleanStudentName(nameDraft)} 이름으로 ${
                  quizInProgress ? '계속하기' : quizFinished ? '확인' : '시작하기'
                }`
              : '이름을 두 글자 이상 써 주세요'}
          </button>
        </form>
      )}

      {tab === 'quiz' && !nameGateOpen && (
        <div className="space-y-3">
          {/* Compact Combined Toolbar: Student Name + Quiz Mode Switcher */}
          <div className="rounded-2xl bg-slate-900/95 border border-slate-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startQuiz('en-to-ko')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    quizMode === 'en-to-ko'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  뜻 맞추기
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz('ko-to-en-choice')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    quizMode === 'ko-to-en-choice'
                      ? 'bg-sky-500 text-slate-950 shadow'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  영어 맞추기
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz('listen-to-ko')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    quizMode === 'listen-to-ko'
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  소리 듣고 뜻
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz('en-def-to-en')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    quizMode === 'en-def-to-en'
                      ? 'bg-rose-400 text-slate-950 shadow'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <BookText className="w-3.5 h-3.5" />
                  영영풀이
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz('ko-to-en-typing')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    quizMode === 'ko-to-en-typing'
                      ? 'bg-violet-500 text-white shadow'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  스펠링
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {requiresName ? (
                  <button
                    type="button"
                    onClick={askForAnotherName}
                    title="이름 바꾸기"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 border border-emerald-400/50 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    <User className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{studentName}</span>
                    <span className="text-slate-400">변경</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-xl bg-slate-950 border border-slate-700 focus-within:border-sky-400 px-2.5 py-1">
                    <User className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="이름 입력 (자동저장)"
                      className="bg-transparent text-xs font-bold text-white outline-none w-28 md:w-32"
                    />
                  </div>
                )}

                {quizReadyVocab.length > 10 && (
                  <div className="inline-flex rounded-xl bg-slate-950 p-0.5 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => startQuiz(quizMode, undefined, '10')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        quizCountOption === '10'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      10문항
                    </button>
                    <button
                      type="button"
                      onClick={() => startQuiz(quizMode, undefined, 'all')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        quizCountOption === 'all'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      전체 {quizReadyVocab.length}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => startQuiz(quizMode)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition"
                >
                  <Shuffle className="w-3.5 h-3.5 text-sky-400" />
                  섞기
                </button>
              </div>
            </div>
          </div>

          {!quizFinished && currentQuestion ? (
            <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-4 md:p-5 space-y-3.5 shadow-2xl">
              {/* Progress Header + Inline Next Button when answered */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs md:text-sm font-bold">
                  <div className="flex items-center gap-3">
                    <span className="text-amber-300">
                      단어 퀴즈 {qIndex + 1} / {questions.length}
                    </span>
                    <span className="text-emerald-300 font-mono">
                      정답 {correctCount}개
                    </span>
                  </div>
                  {answeredCurrent && (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs md:text-sm transition shadow"
                    >
                      <span>
                        {qIndex + 1 >= questions.length ? '결과 보기' : '다음 문제'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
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

              {/* Question Prompt (compact for single-screen fit) */}
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 md:p-5 text-center space-y-2.5">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        className={`flex items-center justify-between gap-2.5 p-3 md:p-3.5 rounded-2xl border-2 text-left font-bold text-sm md:text-base transition ${style}`}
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

              {/* Feedback & Next Button (compact so no scrolling needed) */}
              {answeredCurrent && (
                <div
                  className={`rounded-2xl p-3 md:px-4 border flex flex-wrap items-center justify-between gap-3 ${
                    isCurrentCorrect
                      ? 'bg-emerald-500/10 border-emerald-400/40'
                      : 'bg-rose-500/10 border-rose-400/40'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div
                      className={`font-extrabold text-sm md:text-base ${
                        isCurrentCorrect ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isCurrentCorrect
                        ? '🎉 정답입니다!'
                        : `✗ 정답: "${currentQuestion.correctAnswer}"`}
                    </div>
                    <p className="text-xs text-slate-300 truncate">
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
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm transition shrink-0"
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

                {justEarnedStamp && (
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-400/15 border border-amber-400/50 text-amber-200 text-xs md:text-sm font-extrabold">
                      {justEarnedStamp.tier === 'perfect'
                        ? '🌟 PERFECT 스탬프 획득!'
                        : justEarnedStamp.tier === 'great'
                        ? '🏆 GREAT 스탬프 획득!'
                        : '⭐ GOOD 스탬프 획득!'}{' '}
                      (누적 {stamps.length}개)
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('stamps')}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-extrabold transition"
                    >
                      <span>내 스탬프 판 보기</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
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
                    askForAnotherName();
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
                    <div className="space-y-1.5">
                      {submittingSheet || !sheetResult ? (
                        <div className="text-sm font-extrabold text-sky-300">
                          {autoSavedStudent} 학생의 점수를 저장하는 중입니다...
                        </div>
                      ) : sheetResult.ok ? (
                        <div className="text-sm font-extrabold text-emerald-300">
                          ✓ {autoSavedStudent} 학생의 점수 ({correctCount}/{questions.length}, {accuracy}%)가 선생님 구글 시트에 저장되었습니다!
                        </div>
                      ) : (
                        <>
                          <div className="text-sm font-extrabold text-amber-300">
                            ⚠ {autoSavedStudent} 학생의 점수가 시트에 저장됐는지 확인하지 못했습니다
                          </div>
                          <p className="text-xs font-bold text-slate-300">
                            {sheetResult.message}
                          </p>
                          <button
                            type="button"
                            onClick={() => void resendRef.current?.()}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
                          >
                            <Send className="w-4 h-4" />
                            <span>다시 보내기</span>
                          </button>
                        </>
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
                      ) : (
                        <>
                          <ClipboardCopy className="w-4 h-4 text-sky-400" />
                          <span>결과 요약 복사</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="text-xs md:text-sm font-extrabold text-amber-300">
                      이름을 끝까지 입력한 뒤 [이름으로 데이터 저장하기]를 눌러 주세요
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

      {/* ==================== TAB 3: STUDY STAMP BOARD ==================== */}
      {tab === 'stamps' && (
        <StampBoard
          stamps={stamps}
          studentName={studentName}
          onUpdateStamps={setStamps}
          onStartQuiz={() => resumeOrStartQuiz(quizMode)}
        />
      )}
    </div>
  );
};
