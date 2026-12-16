export type StampTier = 'perfect' | 'great' | 'good';

export interface StudyStamp {
  id: string;
  earnedAt: string; // ISO string
  dateKey: string; // YYYY-MM-DD (local)
  studentName: string;
  setTitle: string;
  quizModeLabel: string;
  score: number;
  total: number;
  accuracy: number;
  tier: StampTier;
}

const STAMPS_STORAGE_KEY = 'vqms_student_stamps_v1';

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadStudyStamps(): StudyStamp[] {
  try {
    const raw = localStorage.getItem(STAMPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudyStamp[]) : [];
  } catch {
    return [];
  }
}

export function addStudyStamp(params: {
  studentName: string;
  setTitle: string;
  quizModeLabel: string;
  score: number;
  total: number;
  accuracy: number;
}): { stamp: StudyStamp; allStamps: StudyStamp[] } {
  const tier: StampTier =
    params.accuracy === 100
      ? 'perfect'
      : params.accuracy >= 80
      ? 'great'
      : 'good';

  const now = new Date();
  const stamp: StudyStamp = {
    id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    earnedAt: now.toISOString(),
    dateKey: getLocalDateKey(now),
    studentName: params.studentName.trim() || '학생',
    setTitle: params.setTitle,
    quizModeLabel: params.quizModeLabel,
    score: params.score,
    total: params.total,
    accuracy: params.accuracy,
    tier,
  };

  const existing = loadStudyStamps();
  const allStamps = [...existing, stamp];
  try {
    localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(allStamps));
  } catch {
    // Ignore storage quota errors
  }
  return { stamp, allStamps };
}

export function clearStudyStamps(): void {
  try {
    localStorage.removeItem(STAMPS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Calculates consecutive days of study ending today (or yesterday).
 */
export function computeStudyStreak(stamps: StudyStamp[]): number {
  if (stamps.length === 0) return 0;
  const uniqueDates = new Set(stamps.map((s) => s.dateKey));
  const today = new Date();
  let streak = 0;

  // Check if studied today; if not, start counting from yesterday
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!uniqueDates.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDates.has(getLocalDateKey(cursor))) {
      return 0;
    }
  }

  while (uniqueDates.has(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getStampLevelInfo(count: number): {
  title: string;
  emoji: string;
  nextGoal: number;
} {
  if (count >= 30) return { title: '전설의 어휘왕', emoji: '👑', nextGoal: 50 };
  if (count >= 20) return { title: '단어 그랜드마스터', emoji: '🏆', nextGoal: 30 };
  if (count >= 10) return { title: '성실한 단어 마스터', emoji: '🏅', nextGoal: 20 };
  if (count >= 5) return { title: '꾸준한 어휘 탐험가', emoji: '🧭', nextGoal: 10 };
  return { title: '새싹 도전자', emoji: '🌱', nextGoal: 5 };
}
