export interface QuizRecord {
  id: string;
  submittedAt: string;
  studentName: string;
  setTitle: string;
  quizModeLabel: string;
  score: number;
  total: number;
  accuracy: number;
  wrongWords: string;
  syncedToSheet: boolean;
}

const RECORDS_STORAGE_KEY = 'vqms_quiz_records_v1';

export function loadQuizRecords(): QuizRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuizRecord[]) : [];
  } catch {
    return [];
  }
}

export function appendQuizRecord(record: QuizRecord): QuizRecord[] {
  const existing = loadQuizRecords();
  const next = [record, ...existing];
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function markQuizRecordSynced(id: string): void {
  const next = loadQuizRecords().map((r) =>
    r.id === id ? { ...r, syncedToSheet: true } : r
  );
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearQuizRecords(): void {
  try {
    localStorage.removeItem(RECORDS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadQuizRecordsCsv(records: QuizRecord[]): void {
  const headers = [
    '제출일시',
    '학생이름',
    '단어장',
    '퀴즈유형',
    '점수',
    '총문항',
    '정답률(%)',
    '틀린단어',
    '구글시트전송',
  ];

  const rows = records.map((r) => [
    new Date(r.submittedAt).toLocaleString('ko-KR'),
    r.studentName,
    r.setTitle,
    r.quizModeLabel,
    r.score,
    r.total,
    r.accuracy,
    r.wrongWords,
    r.syncedToSheet ? '전송완료' : '로컬저장',
  ]);

  const csvLines = [headers, ...rows].map((row) =>
    row.map(escapeCsvCell).join(',')
  );
  // UTF-8 BOM so Korean opens cleanly in Excel
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `단어퀴즈_성적데이터_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
