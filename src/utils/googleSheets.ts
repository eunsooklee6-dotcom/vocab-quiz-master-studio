export const DEFAULT_GOOGLE_SHEET_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw2vJCjNVcjEnZMJrDK68QcriBjs-7AU8B6c3APPLxKIgdYl0z01oFZ5NNdhEz7k2C8/exec';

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

export async function submitVocabQuizToGoogleSheet(
  webhookUrl: string | undefined,
  payload: VocabSubmissionPayload
): Promise<SubmitResult> {
  const url = webhookUrl?.trim();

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
