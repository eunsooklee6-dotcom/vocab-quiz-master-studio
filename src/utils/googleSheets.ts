export const DEFAULT_GOOGLE_SHEET_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycby5NPpiQNM0F8RywvkX2LQKIRdSjRcBGeY5Obhpw3GJA8lhJQscWfIb5CYT0ejeYjqw/exec';

const LEGACY_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw2vJCjNVcjEnZMJrDK68QcriBjs-7AU8B6c3APPLxKIgdYl0z01oFZ5NNdhEz7k2C8/exec';

export function resolveWebhookUrl(url?: string): string {
  const trimmed = url?.trim();
  if (!trimmed || trimmed === LEGACY_WEBHOOK_URL) {
    return DEFAULT_GOOGLE_SHEET_WEBHOOK_URL;
  }
  return trimmed;
}

export interface VocabSubmissionPayload {
  submittedAt: string;
  certificationStage: 'vocab_quiz';
  sessionLabel: string;
  classCode: string;
  studentName: string;
  lessonTitle: string;
  heardCoreCount: number;
  totalCoreCount: number;
  videoProgressPercent: number;
  quizScore: number;
  quizTotal: number;
  quizAccuracyPercent: number;
  wrongQuizDetails: string;
  studentNote?: string;
}

export interface SubmitResult {
  ok: boolean;
  mode: 'google-sheet' | 'local-only';
  message: string;
}

export interface SheetStudentRecord {
  id: string;
  submittedAt: string;
  classCode: string;
  studentName: string;
  setTitle: string;
  quizModeLabel: string;
  score: number;
  total: number;
  accuracy: number;
  wrongWords: string;
  note?: string;
  source: 'google-sheet' | 'local';
}

export async function fetchRecordsFromGoogleSheet(
  webhookUrl: string | undefined
): Promise<{
  ok: boolean;
  records: SheetStudentRecord[];
  message?: string;
}> {
  const url = resolveWebhookUrl(webhookUrl);
  if (!url) {
    return { ok: false, records: [], message: '구글 시트 웹훅 URL이 설정되지 않았습니다.' };
  }

  try {
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) {
      return {
        ok: false,
        records: [],
        message: '구글 시트에서 데이터를 읽지 못했습니다. Apps Script에 doGet 함수를 추가해 배포해 주세요.',
      };
    }
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        records: [],
        message:
          '현재 Apps Script가 저장 전용(doPost)으로 배포되어 있습니다. 아래 안내에 따라 doGet 코드를 추가해 재배포하면 대시보드에 실시간으로 표시됩니다.',
      };
    }

    const rows = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { records?: unknown[] }).records)
      ? (parsed as { records: unknown[] }).records
      : [];

    const records: SheetStudentRecord[] = rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r, idx) => ({
        id: `sheet-${idx}-${String(r.submittedAt ?? idx)}`,
        submittedAt: String(r.submittedAt ?? ''),
        classCode: String(r.classCode ?? ''),
        studentName: String(r.studentName ?? '').trim() || '(이름 없음)',
        setTitle: String(r.lessonTitle ?? r.setTitle ?? ''),
        quizModeLabel: String(r.sessionLabel ?? r.quizModeLabel ?? ''),
        score: Number(r.quizScore ?? r.score ?? 0),
        total: Number(r.quizTotal ?? r.total ?? 0),
        accuracy: Number(r.quizAccuracyPercent ?? r.accuracy ?? 0),
        wrongWords: String(r.wrongQuizDetails ?? r.wrongWords ?? '없음'),
        note: String(r.studentNote ?? r.note ?? ''),
        source: 'google-sheet' as const,
      }))
      .filter((r) => r.total > 0 || r.studentName !== '(이름 없음)');

    return { ok: true, records };
  } catch {
    return {
      ok: false,
      records: [],
      message:
        '구글 시트 실시간 불러오기에 실패했습니다. Apps Script에 doGet 코드를 추가해 재배포했는지 확인해 주세요.',
    };
  }
}

export const GOOGLE_APPS_SCRIPT_DASHBOARD_CODE = `function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = JSON.parse(e.postData.contents);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      '제출일시', '반코드', '학생이름', '단어장', '퀴즈유형',
      '점수', '총문항', '정답률(%)', '틀린단어', '비고'
    ]);
  }

  sheet.appendRow([
    new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
    data.classCode || '',
    data.studentName || '',
    data.lessonTitle || '',
    data.sessionLabel || '',
    data.quizScore,
    data.quizTotal,
    data.quizAccuracyPercent,
    data.wrongQuizDetails || '없음',
    data.studentNote || ''
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var values = sheet.getDataRange().getValues();
  var records = [];

  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[2] && !row[3]) continue;
    records.push({
      submittedAt: String(row[0] || ''),
      classCode: String(row[1] || ''),
      studentName: String(row[2] || ''),
      lessonTitle: String(row[3] || ''),
      sessionLabel: String(row[4] || ''),
      quizScore: Number(row[5] || 0),
      quizTotal: Number(row[6] || 0),
      quizAccuracyPercent: Number(row[7] || 0),
      wrongQuizDetails: String(row[8] || '없음'),
      studentNote: String(row[9] || '')
    });
  }

  records.reverse();
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, records: records }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export async function submitVocabQuizToGoogleSheet(
  webhookUrl: string | undefined,
  payload: VocabSubmissionPayload
): Promise<SubmitResult> {
  const url = resolveWebhookUrl(webhookUrl);

  if (!url) {
    return {
      ok: true,
      mode: 'local-only',
      message:
        '단어 퀴즈 인증이 이 기기에 기록되었습니다. (구글 시트 웹훅 미연결 상태 — 아래 결과 요약 복사로 선생님께 제출할 수 있습니다.)',
    };
  }

  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      return {
        ok: false,
        mode: 'google-sheet',
        message: '올바른 https:// 구글 Apps Script 웹 앱 URL이 아닙니다.',
      };
    }

    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    return {
      ok: true,
      mode: 'google-sheet',
      message: '단어 퀴즈 인증 기록이 선생님 구글 시트로 전송되었습니다!',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '네트워크 오류';
    return {
      ok: false,
      mode: 'google-sheet',
      message: `구글 시트 전송 중 오류가 발생했습니다: ${msg}`,
    };
  }
}
