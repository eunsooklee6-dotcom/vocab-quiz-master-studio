import { DEFAULT_VOCAB_PRESET } from '../data/defaultVocabPreset';
import type { VocabItem, VocabSetData } from '../types/vocab';
import { DEFAULT_GOOGLE_SHEET_WEBHOOK_URL } from './googleSheets';

const STORAGE_KEY = 'vqms_vocab_set_v2';

export function loadVocabSetFromStorage(): VocabSetData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VOCAB_PRESET;
    const parsed = JSON.parse(raw) as Partial<VocabSetData>;
    if (!parsed || !Array.isArray(parsed.vocabulary)) {
      return DEFAULT_VOCAB_PRESET;
    }
    return {
      ...DEFAULT_VOCAB_PRESET,
      ...parsed,
      schemaVersion: '2.0',
      googleSheetWebhookUrl:
        parsed.googleSheetWebhookUrl?.trim() || DEFAULT_GOOGLE_SHEET_WEBHOOK_URL,
      vocabulary: parsed.vocabulary,
    };
  } catch {
    return DEFAULT_VOCAB_PRESET;
  }
}

export function saveVocabSetToStorage(data: VocabSetData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function normalizeVocabArray(arr: unknown[]): VocabItem[] {
  return arr
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map((v, idx) => ({
      id: typeof v.id === 'string' && v.id.trim() ? v.id : `vocab-${Date.now()}-${idx + 1}`,
      word: String(v.word ?? '').trim(),
      phonetic: typeof v.phonetic === 'string' ? v.phonetic.trim() : '',
      partOfSpeech: typeof v.partOfSpeech === 'string' && v.partOfSpeech.trim() ? v.partOfSpeech.trim() : '단어',
      meaning: String(v.meaning ?? '').trim(),
      englishDefinition:
        typeof v.englishDefinition === 'string'
          ? v.englishDefinition.trim()
          : undefined,
      example: String(v.example ?? '').trim(),
      exampleKorean: String(v.exampleKorean ?? '').trim(),
    }))
    .filter((v) => v.word.length > 0);
}

/**
 * Parses either a VocabSetData JSON, a YouTube Listening Master Studio LessonData JSON,
 * or a plain VocabItem[] array.
 */
export function parseVocabJson(
  rawInput: string,
  current: VocabSetData
): { ok: true; data: VocabSetData } | { ok: false; error: string } {
  try {
    const clean = stripJsonCodeFences(rawInput);
    const parsed = JSON.parse(clean) as unknown;

    if (Array.isArray(parsed)) {
      const vocab = normalizeVocabArray(parsed);
      if (vocab.length === 0) {
        return { ok: false, error: '유효한 단어(word) 항목을 찾을 수 없습니다.' };
      }
      return {
        ok: true,
        data: {
          ...current,
          vocabulary: vocab,
          updatedAt: new Date().toISOString(),
        },
      };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '올바른 JSON 객체 또는 배열 형식이 아닙니다.' };
    }

    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.vocabulary)) {
      return { ok: false, error: 'JSON 안에 "vocabulary" 배열이 필요합니다.' };
    }

    const vocab = normalizeVocabArray(obj.vocabulary);
    if (vocab.length === 0) {
      return { ok: false, error: '"vocabulary" 배열에 유효한 단어가 없습니다.' };
    }

    return {
      ok: true,
      data: {
        ...current,
        title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : current.title,
        subtitle: typeof obj.subtitle === 'string' && obj.subtitle.trim() ? obj.subtitle.trim() : current.subtitle,
        targetGrade:
          typeof obj.targetGrade === 'string' && obj.targetGrade.trim()
            ? obj.targetGrade.trim()
            : current.targetGrade,
        sourceText:
          typeof obj.sourceText === 'string' && obj.sourceText.trim()
            ? obj.sourceText
            : current.sourceText,
        vocabulary: vocab,
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'JSON 파싱 오류';
    return { ok: false, error: `JSON 형식이 올바르지 않습니다: ${msg}` };
  }
}
