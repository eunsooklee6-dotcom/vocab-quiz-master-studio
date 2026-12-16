export type StampTier = 'perfect' | 'great' | 'good' | 'revive';

export const MAX_REVIVE_TICKETS = 3;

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

export function getUsedReviveCount(stamps: StudyStamp[]): number {
  return stamps.filter((s) => s.tier === 'revive').length;
}

export function getRemainingReviveTickets(stamps: StudyStamp[]): number {
  return Math.max(0, MAX_REVIVE_TICKETS - getUsedReviveCount(stamps));
}

/**
 * Uses 1 revive/exemption ticket (out of 3) so a missed day (sick/travel)
 * does not break the 21-day mission or study streak.
 * Automatically rescues yesterday if yesterday was the missed gap, otherwise stamps today.
 */
export function useReviveTicket(
  studentName?: string
): { ok: true; stamp: StudyStamp; allStamps: StudyStamp[]; rescuedYesterday: boolean } | { ok: false; reason: string } {
  const existing = loadStudyStamps();
  if (getRemainingReviveTickets(existing) <= 0) {
    return { ok: false, reason: '부활권(면제권) 3장을 모두 사용했습니다.' };
  }

  const uniqueDates = new Set(existing.map((s) => s.dateKey));
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const twoDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);

  const yesterdayKey = getLocalDateKey(yesterday);
  const twoDaysAgoKey = getLocalDateKey(twoDaysAgo);

  // If they studied 2 days ago and missed yesterday, rescue yesterday to keep streak alive!
  const shouldRescueYesterday =
    !uniqueDates.has(yesterdayKey) && uniqueDates.has(twoDaysAgoKey);

  const targetDate = shouldRescueYesterday ? yesterday : now;
  const targetDateKey = getLocalDateKey(targetDate);

  const stamp: StudyStamp = {
    id: `revive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    earnedAt: targetDate.toISOString(),
    dateKey: targetDateKey,
    studentName: studentName?.trim() || existing[existing.length - 1]?.studentName || '학생',
    setTitle: shouldRescueYesterday ? '어제 결석 부활' : '오늘 결석 면제',
    quizModeLabel: '부활권(면제권)',
    score: 0,
    total: 0,
    accuracy: 100,
    tier: 'revive',
  };

  const allStamps = [...existing, stamp];
  try {
    localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(allStamps));
  } catch {
    // Ignore storage quota errors
  }

  return { ok: true, stamp, allStamps, rescuedYesterday: shouldRescueYesterday };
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
  if (count >= 21) return { title: '21일 미션 완주왕', emoji: '👑', nextGoal: 42 };
  if (count >= 14) return { title: '3주차 단어 마스터', emoji: '🏅', nextGoal: 21 };
  if (count >= 7) return { title: '2주차 어휘 탐험가', emoji: '🧭', nextGoal: 21 };
  return { title: '1주차 새싹 도전자', emoji: '🌱', nextGoal: 21 };
}
