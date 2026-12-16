import { findCoreVocabByExample, findCoreVocabByWord } from '../data/coreVocabulary';
import { MINI_DICTIONARY, type DictEntry } from '../data/miniDictionary';
import type { VocabItem } from '../types/vocab';
import { generateGradeExampleSentence } from './exampleGenerator';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet', 'for',
  'in', 'on', 'at', 'to', 'from', 'by', 'with', 'of', 'as', 'into',
  'onto', 'upon', 'about', 'over', 'under', 'above', 'below', 'between',
  'among', 'before', 'after', 'around', 'near', 'off', 'out', 'up', 'down',
  'i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself',
  'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself',
  'it', 'its', 'itself', 'we', 'us', 'our', 'ours', 'ourselves',
  'they', 'them', 'their', 'theirs', 'themselves',
  'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what',
  'where', 'when', 'why', 'how',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing', 'done',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'not', 'no', 'yes', 'oh', 'uh', 'um', 'ah', 'hey', 'hi', 'hello', 'okay', 'ok',
  'well', 'just', 'very', 'too', 'also', 'here', 'there', 'then', 'now',
  'than', 'more', 'most', 'much', 'many', 'some', 'any', 'all', 'both',
  'each', 'every', 'other', 'another', 'such', 'only', 'own', 'same',
  'get', 'got', 'gotten', 'go', 'goes', 'went', 'gone', 'going',
  'come', 'came', 'coming', 'make', 'made', 'making', 'take', 'took', 'taken',
  'give', 'gave', 'given', 'see', 'saw', 'seen', 'know', 'knew', 'known',
  'think', 'thought', 'say', 'said', 'tell', 'told', 'ask', 'asked',
  'want', 'wanted', 'need', 'needed', 'use', 'used', 'using', 'try', 'tried',
  'look', 'looked', 'looking', 'put', 'let', 'set', 'run', 'ran',
  'thing', 'things', 'way', 'time', 'day', 'year', 'man', 'woman', 'people',
  'good', 'bad', 'big', 'small', 'long', 'new', 'old', 'great', 'little',
  'right', 'left', 'high', 'low', 'first', 'last', 'next',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'don', 'doesn', 'didn', 'won', 'wouldn', 'couldn', 'shouldn', 'isn', 'aren',
  'wasn', 'weren', 'haven', 'hasn', 'hadn', 'can', 'll', 've', 're', 's', 't', 'd', 'm',
]);

const PHRASE_KEYS = Object.keys(MINI_DICTIONARY)
  .filter((k) => k.includes(' '))
  .sort((a, b) => b.length - a.length);

/**
 * Splits raw English text/dialogue into clean sentences.
 * Strips optional timestamps (e.g. [01:23]) and speaker labels (e.g. "Monica: ").
 */
export function splitIntoSentences(rawText: string): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, ' ')
    .replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?\s+/gm, '');

  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences: string[] = [];
  for (const line of lines) {
    // Strip leading "Speaker: " if present
    const withoutSpeaker = line.replace(/^[A-Z][a-zA-Z\s]{1,18}:\s+/, '');
    const parts = withoutSpeaker
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4 && /[a-zA-Z]/.test(s));
    sentences.push(...parts);
  }
  return sentences;
}

function lookupWithLemma(rawWord: string): { base: string; entry: DictEntry } | null {
  const w = rawWord.toLowerCase();
  if (MINI_DICTIONARY[w]) return { base: w, entry: MINI_DICTIONARY[w] };

  const candidates: string[] = [];
  if (w.endsWith('ies') && w.length > 4) candidates.push(w.slice(0, -3) + 'y');
  if (w.endsWith('es') && w.length > 3) candidates.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith('s') && w.length > 3) candidates.push(w.slice(0, -1));
  if (w.endsWith('ied') && w.length > 4) candidates.push(w.slice(0, -3) + 'y');
  if (w.endsWith('ed') && w.length > 4) {
    candidates.push(w.slice(0, -2), w.slice(0, -1));
    if (w.length > 5 && w[w.length - 3] === w[w.length - 4]) {
      candidates.push(w.slice(0, -3));
    }
  }
  if (w.endsWith('ing') && w.length > 5) {
    candidates.push(w.slice(0, -3), w.slice(0, -3) + 'e');
    if (w.length > 6 && w[w.length - 4] === w[w.length - 5]) {
      candidates.push(w.slice(0, -4));
    }
  }
  if (w.endsWith('ly') && w.length > 4) {
    candidates.push(w.slice(0, -2));
    if (w.endsWith('ily')) candidates.push(w.slice(0, -3) + 'y');
  }
  if (w.endsWith('er') && w.length > 4) candidates.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith('est') && w.length > 5) candidates.push(w.slice(0, -3), w.slice(0, -2));

  for (const cand of candidates) {
    if (MINI_DICTIONARY[cand]) {
      return { base: cand, entry: MINI_DICTIONARY[cand] };
    }
  }
  return null;
}

function guessPartOfSpeech(word: string): string {
  const w = word.toLowerCase();
  if (w.endsWith('ly')) return '부사';
  if (w.endsWith('tion') || w.endsWith('sion') || w.endsWith('ment') || w.endsWith('ness') || w.endsWith('ity')) {
    return '명사';
  }
  if (w.endsWith('ful') || w.endsWith('less') || w.endsWith('ous') || w.endsWith('ive') || w.endsWith('able') || w.endsWith('ible')) {
    return '형용사';
  }
  if (w.endsWith('ize') || w.endsWith('ise') || w.endsWith('ate')) return '동사';
  return '명사';
}

export interface ExtractOptions {
  maxWords?: number;
  preferDictionaryWords?: boolean;
  targetGrade?: string;
}

function isRealSentence(sentence: string, word: string): boolean {
  const s = sentence.trim();
  if (!s) return false;
  if (s.toLowerCase() === word.trim().toLowerCase()) return false;
  const wordCount = s.split(/\s+/).filter(Boolean).length;
  return wordCount >= 3;
}

function extractBracketedVocabulary(
  rawText: string,
  maxWords: number,
  targetGrade: string
): VocabItem[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const items: VocabItem[] = [];
  const seen = new Set<string>();
  const stamp = Date.now();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;

    // Match: "1. [word] English example..." or "[word] English example..."
    const match = line.match(/^(?:\d+[.)]\s*)?\[([^\]]+)\]\s*(.*)$/);
    if (!match) continue;

    const rawWord = match[1].trim();
    const normalizedKey = rawWord.toLowerCase().replace(/[’‘]/g, "'");
    if (!rawWord || seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);

    let example = match[2].trim();
    let exampleKorean = '';

    // Check next non-empty line for "→ Korean translation"
    for (let j = i + 1; j < lines.length; j += 1) {
      const nextLine = lines[j].trim();
      if (!nextLine) continue;
      if (/^(?:→|->|=>|▶|-)\s*/.test(nextLine)) {
        exampleKorean = nextLine.replace(/^(?:→|->|=>|▶|-)\s*/, '').trim();
        i = j;
      }
      break;
    }

    // 예문까지 일치하는 검수된 뜻 → 내장 사전 → 검수된 단어 → 원형 추정 순으로 찾는다.
    const dictEntry =
      findCoreVocabByExample(rawWord, example) ??
      MINI_DICTIONARY[normalizedKey] ??
      findCoreVocabByWord(rawWord) ??
      lookupWithLemma(normalizedKey)?.entry ??
      null;

    const item: VocabItem = {
      id: `vocab-${stamp}-${items.length + 1}`,
      word: rawWord.replace(/[’‘]/g, "'"),
      phonetic: dictEntry?.phonetic ?? '',
      partOfSpeech:
        dictEntry?.pos ??
        (rawWord.includes(' ') ? '숙어' : guessPartOfSpeech(rawWord)),
      meaning: dictEntry?.meaning ?? '',
      example,
      exampleKorean,
    };

    if (!isRealSentence(item.example, item.word)) {
      item.example = generateGradeExampleSentence(item, targetGrade, items.length);
    }

    items.push(item);
    if (items.length >= maxWords) break;
  }

  return items;
}

/**
 * Extracts key vocabulary & idioms from English sentences,
 * linking each word to the exact sentence where it appears.
 * Automatically supports "[word] Example sentence \n → Korean translation" format!
 */
export function extractVocabularyFromText(
  rawText: string,
  options: ExtractOptions = {}
): VocabItem[] {
  const maxWords = options.maxWords ?? 100;
  const targetGrade = options.targetGrade ?? '한국 중학교 2학년';

  // Priority 1: Explicit [word] bracket format (e.g. "1. [marathon] He ran... \n → 그는...")
  const bracketed = extractBracketedVocabulary(rawText, maxWords, targetGrade);
  if (bracketed.length > 0) {
    return bracketed;
  }

  const sentences = splitIntoSentences(rawText);
  if (sentences.length === 0) return [];

  interface Candidate {
    word: string;
    phonetic: string;
    partOfSpeech: string;
    meaning: string;
    example: string;
    score: number;
    order: number;
  }

  const found = new Map<string, Candidate>();
  let orderCounter = 0;

  for (const sentence of sentences) {
    const lowerSentence = sentence.toLowerCase();

    // 1. Check multi-word idioms / phrasal verbs first
    for (const phrase of PHRASE_KEYS) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(lowerSentence) && !found.has(phrase)) {
        const entry = MINI_DICTIONARY[phrase];
        found.set(phrase, {
          word: phrase,
          phonetic: entry.phonetic ?? '',
          partOfSpeech: entry.pos,
          meaning: entry.meaning,
          example: sentence,
          score: 100,
          order: orderCounter++,
        });
      }
    }

    // 2. Tokenize single words
    const tokens = sentence.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? [];
    for (let i = 0; i < tokens.length; i += 1) {
      const raw = tokens[i];
      if (raw.includes("'")) continue; // skip contractions
      const lower = raw.toLowerCase();
      if (lower.length < 3 || STOP_WORDS.has(lower)) continue;

      const dictMatch = lookupWithLemma(lower);
      const key = dictMatch ? dictMatch.base : lower;

      if (found.has(key)) continue;

      // Skip capitalized proper nouns mid-sentence unless in dictionary
      const isCapitalized = raw[0] === raw[0].toUpperCase() && raw[0] !== raw[0].toLowerCase();
      if (isCapitalized && i > 0 && !dictMatch) continue;

      if (dictMatch) {
        found.set(key, {
          word: dictMatch.base,
          phonetic: dictMatch.entry.phonetic ?? '',
          partOfSpeech: dictMatch.entry.pos,
          meaning: dictMatch.entry.meaning,
          example: sentence,
          score: 80 + Math.min(dictMatch.base.length, 12),
          order: orderCounter++,
        });
      } else {
        found.set(key, {
          word: lower,
          phonetic: '',
          partOfSpeech: guessPartOfSpeech(lower),
          meaning: '',
          example: sentence,
          score: 20 + Math.min(lower.length, 15),
          order: orderCounter++,
        });
      }
    }
  }

  // Sort by score (dictionary & idioms first, then longer words), then slice to maxWords, then restore appearance order
  const selected = Array.from(found.values())
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, maxWords)
    .sort((a, b) => a.order - b.order);

  const stamp = Date.now();
  return selected.map((c, idx) => {
    const baseItem: VocabItem = {
      id: `vocab-${stamp}-${idx + 1}`,
      word: c.word,
      phonetic: c.phonetic,
      partOfSpeech: c.partOfSpeech,
      meaning: c.meaning,
      example: c.example,
      exampleKorean: '',
    };

    if (!isRealSentence(baseItem.example, baseItem.word)) {
      baseItem.example = generateGradeExampleSentence(baseItem, targetGrade, idx);
    }
    return baseItem;
  });
}

async function translateEnToKo(text: string): Promise<string> {
  if (!text.trim()) return '';
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t&q=${encodeURIComponent(
      text
    )}`;
    const res = await fetch(url);
    if (!res.ok) return '';
    const data = (await res.json()) as unknown;
    if (Array.isArray(data) && Array.isArray(data[0])) {
      return (data[0] as Array<[string]>)
        .map((chunk) => (Array.isArray(chunk) ? chunk[0] : ''))
        .join('')
        .trim();
    }
    return '';
  } catch {
    return '';
  }
}

async function fetchPhonetic(word: string): Promise<string> {
  if (!word || word.includes(' ')) return '';
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
    );
    if (!res.ok) return '';
    const data = (await res.json()) as Array<{ phonetic?: string; phonetics?: Array<{ text?: string }> }>;
    if (!Array.isArray(data) || !data[0]) return '';
    const p =
      data[0].phonetic ||
      data[0].phonetics?.find((item) => item.text)?.text ||
      '';
    return p;
  } catch {
    return '';
  }
}

/**
 * Optionally enriches missing Korean meanings, phonetics, and example translations
 * using free public endpoints when online. Fails gracefully if offline.
 */
export async function enrichVocabOnline(
  items: VocabItem[],
  onProgress?: (done: number, total: number) => void
): Promise<VocabItem[]> {
  const result = [...items];
  const sentenceCache = new Map<string, string>();

  for (let i = 0; i < result.length; i += 1) {
    const item = result[i];
    let updated = { ...item };

    if (!updated.meaning.trim() && updated.word.trim()) {
      const ko = await translateEnToKo(updated.word);
      if (ko) updated.meaning = ko;
    }

    if (!updated.phonetic?.trim() && updated.word.trim()) {
      const ph = await fetchPhonetic(updated.word);
      if (ph) updated.phonetic = ph;
    }

    if (!updated.exampleKorean.trim() && updated.example.trim()) {
      const cached = sentenceCache.get(updated.example);
      if (cached !== undefined) {
        updated.exampleKorean = cached;
      } else {
        const koEx = await translateEnToKo(updated.example);
        if (koEx) {
          sentenceCache.set(updated.example, koEx);
          updated.exampleKorean = koEx;
        }
      }
    }

    result[i] = updated;
    onProgress?.(i + 1, result.length);
  }

  return result;
}
