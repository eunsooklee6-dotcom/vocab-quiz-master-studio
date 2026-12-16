import { DEFAULT_VOCAB_PRESET } from '../data/defaultVocabPreset';
import type { VocabItem, VocabSetData } from '../types/vocab';

const KEY_STR_URI =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$';

const baseReverseDic: Record<string, Record<string, number>> = {};

function getBaseValue(alphabet: string, character: string): number {
  if (!baseReverseDic[alphabet]) {
    baseReverseDic[alphabet] = {};
    for (let i = 0; i < alphabet.length; i += 1) {
      baseReverseDic[alphabet][alphabet.charAt(i)] = i;
    }
  }
  return baseReverseDic[alphabet][character];
}

function lzCompress(
  uncompressed: string,
  bitsPerChar: number,
  getCharFromInt: (a: number) => string
): string {
  if (uncompressed == null) return '';
  let i: number;
  let value: number;
  const contextDictionary: Record<string, number> = {};
  const contextDictionaryToCreate: Record<string, boolean> = {};
  let contextC = '';
  let contextWC = '';
  let contextW = '';
  let contextEnlargeIn = 2;
  let contextDictSize = 3;
  let contextNumBits = 2;
  const contextData: string[] = [];
  let contextDataVal = 0;
  let contextDataPosition = 0;

  for (let ii = 0; ii < uncompressed.length; ii += 1) {
    contextC = uncompressed.charAt(ii);
    if (!Object.prototype.hasOwnProperty.call(contextDictionary, contextC)) {
      contextDictionary[contextC] = contextDictSize++;
      contextDictionaryToCreate[contextC] = true;
    }

    contextWC = contextW + contextC;
    if (Object.prototype.hasOwnProperty.call(contextDictionary, contextWC)) {
      contextW = contextWC;
    } else {
      if (Object.prototype.hasOwnProperty.call(contextDictionaryToCreate, contextW)) {
        if (contextW.charCodeAt(0) < 256) {
          for (i = 0; i < contextNumBits; i++) {
            contextDataVal = contextDataVal << 1;
            if (contextDataPosition === bitsPerChar - 1) {
              contextDataPosition = 0;
              contextData.push(getCharFromInt(contextDataVal));
              contextDataVal = 0;
            } else {
              contextDataPosition++;
            }
          }
          value = contextW.charCodeAt(0);
          for (i = 0; i < 8; i++) {
            contextDataVal = (contextDataVal << 1) | (value & 1);
            if (contextDataPosition === bitsPerChar - 1) {
              contextDataPosition = 0;
              contextData.push(getCharFromInt(contextDataVal));
              contextDataVal = 0;
            } else {
              contextDataPosition++;
            }
            value = value >> 1;
          }
        } else {
          value = 1;
          for (i = 0; i < contextNumBits; i++) {
            contextDataVal = (contextDataVal << 1) | value;
            if (contextDataPosition === bitsPerChar - 1) {
              contextDataPosition = 0;
              contextData.push(getCharFromInt(contextDataVal));
              contextDataVal = 0;
            } else {
              contextDataPosition++;
            }
            value = 0;
          }
          value = contextW.charCodeAt(0);
          for (i = 0; i < 16; i++) {
            contextDataVal = (contextDataVal << 1) | (value & 1);
            if (contextDataPosition === bitsPerChar - 1) {
              contextDataPosition = 0;
              contextData.push(getCharFromInt(contextDataVal));
              contextDataVal = 0;
            } else {
              contextDataPosition++;
            }
            value = value >> 1;
          }
        }
        contextEnlargeIn--;
        if (contextEnlargeIn === 0) {
          contextEnlargeIn = Math.pow(2, contextNumBits);
          contextNumBits++;
        }
        delete contextDictionaryToCreate[contextW];
      } else {
        value = contextDictionary[contextW];
        for (i = 0; i < contextNumBits; i++) {
          contextDataVal = (contextDataVal << 1) | (value & 1);
          if (contextDataPosition === bitsPerChar - 1) {
            contextDataPosition = 0;
            contextData.push(getCharFromInt(contextDataVal));
            contextDataVal = 0;
          } else {
            contextDataPosition++;
          }
          value = value >> 1;
        }
      }
      contextEnlargeIn--;
      if (contextEnlargeIn === 0) {
        contextEnlargeIn = Math.pow(2, contextNumBits);
        contextNumBits++;
      }
      contextDictionary[contextWC] = contextDictSize++;
      contextW = String(contextC);
    }
  }

  if (contextW !== '') {
    if (Object.prototype.hasOwnProperty.call(contextDictionaryToCreate, contextW)) {
      if (contextW.charCodeAt(0) < 256) {
        for (i = 0; i < contextNumBits; i++) {
          contextDataVal = contextDataVal << 1;
          if (contextDataPosition === bitsPerChar - 1) {
            contextDataPosition = 0;
            contextData.push(getCharFromInt(contextDataVal));
            contextDataVal = 0;
          } else {
            contextDataPosition++;
          }
        }
        value = contextW.charCodeAt(0);
        for (i = 0; i < 8; i++) {
          contextDataVal = (contextDataVal << 1) | (value & 1);
          if (contextDataPosition === bitsPerChar - 1) {
            contextDataPosition = 0;
            contextData.push(getCharFromInt(contextDataVal));
            contextDataVal = 0;
          } else {
            contextDataPosition++;
          }
          value = value >> 1;
        }
      } else {
        value = 1;
        for (i = 0; i < contextNumBits; i++) {
          contextDataVal = (contextDataVal << 1) | value;
          if (contextDataPosition === bitsPerChar - 1) {
            contextDataPosition = 0;
            contextData.push(getCharFromInt(contextDataVal));
            contextDataVal = 0;
          } else {
            contextDataPosition++;
          }
          value = 0;
        }
        value = contextW.charCodeAt(0);
        for (i = 0; i < 16; i++) {
          contextDataVal = (contextDataVal << 1) | (value & 1);
          if (contextDataPosition === bitsPerChar - 1) {
            contextDataPosition = 0;
            contextData.push(getCharFromInt(contextDataVal));
            contextDataVal = 0;
          } else {
            contextDataPosition++;
          }
          value = value >> 1;
        }
      }
      contextEnlargeIn--;
      if (contextEnlargeIn === 0) {
        contextEnlargeIn = Math.pow(2, contextNumBits);
        contextNumBits++;
      }
      delete contextDictionaryToCreate[contextW];
    } else {
      value = contextDictionary[contextW];
      for (i = 0; i < contextNumBits; i++) {
        contextDataVal = (contextDataVal << 1) | (value & 1);
        if (contextDataPosition === bitsPerChar - 1) {
          contextDataPosition = 0;
          contextData.push(getCharFromInt(contextDataVal));
          contextDataVal = 0;
        } else {
          contextDataPosition++;
        }
        value = value >> 1;
      }
    }
    contextEnlargeIn--;
    if (contextEnlargeIn === 0) {
      contextEnlargeIn = Math.pow(2, contextNumBits);
      contextNumBits++;
    }
  }

  value = 2;
  for (i = 0; i < contextNumBits; i++) {
    contextDataVal = (contextDataVal << 1) | (value & 1);
    if (contextDataPosition === bitsPerChar - 1) {
      contextDataPosition = 0;
      contextData.push(getCharFromInt(contextDataVal));
      contextDataVal = 0;
    } else {
      contextDataPosition++;
    }
    value = value >> 1;
  }

  while (true) {
    contextDataVal = contextDataVal << 1;
    if (contextDataPosition === bitsPerChar - 1) {
      contextData.push(getCharFromInt(contextDataVal));
      break;
    } else {
      contextDataPosition++;
    }
  }
  return contextData.join('');
}

function lzDecompress(
  length: number,
  resetValue: number,
  getNextValue: (index: number) => number
): string | null {
  const dictionary: Array<string | number> = [];
  let next: number;
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = '';
  const result: string[] = [];
  let i: number;
  let w: string;
  let bits: number;
  let resb: number;
  let maxpower: number;
  let power: number;
  let c: string;
  const data = { val: getNextValue(0), position: resetValue, index: 1 };

  for (i = 0; i < 3; i += 1) {
    dictionary[i] = i;
  }

  bits = 0;
  maxpower = Math.pow(2, 2);
  power = 1;
  while (power !== maxpower) {
    resb = data.val & data.position;
    data.position >>= 1;
    if (data.position === 0) {
      data.position = resetValue;
      data.val = getNextValue(data.index++);
    }
    bits |= (resb > 0 ? 1 : 0) * power;
    power <<= 1;
  }

  switch ((next = bits)) {
    case 0:
      bits = 0;
      maxpower = Math.pow(2, 8);
      power = 1;
      while (power !== maxpower) {
        resb = data.val & data.position;
        data.position >>= 1;
        if (data.position === 0) {
          data.position = resetValue;
          data.val = getNextValue(data.index++);
        }
        bits |= (resb > 0 ? 1 : 0) * power;
        power <<= 1;
      }
      c = String.fromCharCode(bits);
      break;
    case 1:
      bits = 0;
      maxpower = Math.pow(2, 16);
      power = 1;
      while (power !== maxpower) {
        resb = data.val & data.position;
        data.position >>= 1;
        if (data.position === 0) {
          data.position = resetValue;
          data.val = getNextValue(data.index++);
        }
        bits |= (resb > 0 ? 1 : 0) * power;
        power <<= 1;
      }
      c = String.fromCharCode(bits);
      break;
    case 2:
      return '';
    default:
      return null;
  }

  dictionary[3] = c;
  w = c;
  result.push(c);

  while (true) {
    if (data.index > length) return '';

    bits = 0;
    maxpower = Math.pow(2, numBits);
    power = 1;
    while (power !== maxpower) {
      resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) {
        data.position = resetValue;
        data.val = getNextValue(data.index++);
      }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }

    switch ((next = bits)) {
      case 0:
        bits = 0;
        maxpower = Math.pow(2, 8);
        power = 1;
        while (power !== maxpower) {
          resb = data.val & data.position;
          data.position >>= 1;
          if (data.position === 0) {
            data.position = resetValue;
            data.val = getNextValue(data.index++);
          }
          bits |= (resb > 0 ? 1 : 0) * power;
          power <<= 1;
        }
        dictionary[dictSize++] = String.fromCharCode(bits);
        next = dictSize - 1;
        enlargeIn--;
        break;
      case 1:
        bits = 0;
        maxpower = Math.pow(2, 16);
        power = 1;
        while (power !== maxpower) {
          resb = data.val & data.position;
          data.position >>= 1;
          if (data.position === 0) {
            data.position = resetValue;
            data.val = getNextValue(data.index++);
          }
          bits |= (resb > 0 ? 1 : 0) * power;
          power <<= 1;
        }
        dictionary[dictSize++] = String.fromCharCode(bits);
        next = dictSize - 1;
        enlargeIn--;
        break;
      case 2:
        return result.join('');
    }

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }

    if (dictionary[next] !== undefined) {
      entry = String(dictionary[next]);
    } else if (next === dictSize) {
      entry = w + w.charAt(0);
    } else {
      return null;
    }
    result.push(entry);

    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;

    w = entry;

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  }
}

export function compressToURI(input: string): string {
  if (input == null) return '';
  return lzCompress(input, 6, (a) => KEY_STR_URI.charAt(a));
}

export function decompressFromURI(input: string): string | null {
  if (!input) return null;
  const fixed = input.replace(/ /g, '+');
  return lzDecompress(fixed.length, 32, (idx) =>
    getBaseValue(KEY_STR_URI, fixed.charAt(idx))
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deflateCompressToBase64Url(text: string): Promise<string | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([new TextEncoder().encode(text)])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return toBase64Url(new Uint8Array(buf));
  } catch {
    return null;
  }
}

async function deflateDecompressFromBase64Url(encoded: string): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const bytes = fromBase64Url(encoded);
    const stream = new Blob([bytes.buffer as ArrayBuffer])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  } catch {
    return null;
  }
}

function buildCompactPayload(data: VocabSetData): string {
  const compact = {
    t: data.title,
    s: data.subtitle !== '문장 속 필수 단어 & 숙어 마스터' ? data.subtitle : undefined,
    g: data.targetGrade !== '한국 중학교 2학년' ? data.targetGrade : undefined,
    w: data.googleSheetWebhookUrl?.trim() || undefined,
    c: data.classCode?.trim() || undefined,
    v: data.vocabulary.map((item) => [
      item.word,
      item.phonetic ?? '',
      item.partOfSpeech,
      item.meaning,
      item.example,
      item.exampleKorean,
      item.englishDefinition ?? '',
    ]),
  };
  return JSON.stringify(compact);
}

function isSameAsDefaultPreset(data: VocabSetData): boolean {
  if (data.googleSheetWebhookUrl?.trim() || data.classCode?.trim()) return false;
  if (data.title !== DEFAULT_VOCAB_PRESET.title) return false;
  if (data.vocabulary.length !== DEFAULT_VOCAB_PRESET.vocabulary.length) return false;
  return data.vocabulary.every(
    (v, i) =>
      v.word === DEFAULT_VOCAB_PRESET.vocabulary[i].word &&
      v.meaning === DEFAULT_VOCAB_PRESET.vocabulary[i].meaning &&
      v.example === DEFAULT_VOCAB_PRESET.vocabulary[i].example
  );
}

function getHashParam(key: string): string | null {
  const rawHash = window.location.hash || '';
  if (!rawHash.startsWith('#')) return null;
  const body = rawHash.slice(1);
  // Direct format: #z=... or #v=... or #s=...
  if (body.startsWith(`${key}=`)) {
    return body.slice(key.length + 1).split('&')[0] || null;
  }
  const params = new URLSearchParams(body);
  return params.get(key);
}

export function hasStudentShareParams(): boolean {
  const params = new URLSearchParams(window.location.search);
  return Boolean(
    params.get('id') ||
      params.get('mode') === 'student' ||
      params.get('s') ||
      params.get('z') ||
      params.get('p') ||
      params.get('student') ||
      getHashParam('z') ||
      getHashParam('v') ||
      getHashParam('s')
  );
}

/**
 * Creates an ultra-short student share link (?id=XXXXXXXXX, ~76 chars)
 * using dpaste.com (CORS-enabled, 365-day retention), with automatic fallback
 * to self-contained #z= compressed hash link if offline.
 */
export async function createShortSharedVocabLink(
  data: VocabSetData
): Promise<{ url: string; isShort: boolean }> {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  if (isSameAsDefaultPreset(data)) {
    return { url: `${baseUrl}?mode=student&p=1`, isShort: true };
  }

  const json = buildCompactPayload(data);
  try {
    const body = new URLSearchParams({
      content: json,
      syntax: 'json',
      expiry_days: '365',
    });
    const res = await fetch('https://dpaste.com/api/v2/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (res.ok) {
      const text = (await res.text()).trim();
      const idMatch = text.match(/dpaste\.com\/([A-Za-z0-9]+)/i);
      if (idMatch && idMatch[1]) {
        return {
          url: `${baseUrl}?id=${idMatch[1]}`,
          isShort: true,
        };
      }
    }
  } catch {
    // Fall back to self-contained hash link below
  }

  const fallbackUrl = await buildSharedVocabLink(data);
  return { url: fallbackUrl, isShort: false };
}

export function buildSharedVocabLinkSync(data: VocabSetData): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  if (isSameAsDefaultPreset(data)) {
    return `${baseUrl}?mode=student&p=1`;
  }
  const json = buildCompactPayload(data);
  const encoded = compressToURI(json);
  return `${baseUrl}?mode=student#v=${encoded}`;
}

export async function buildSharedVocabLink(data: VocabSetData): Promise<string> {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  if (isSameAsDefaultPreset(data)) {
    return `${baseUrl}?mode=student&p=1`;
  }

  const json = buildCompactPayload(data);
  const deflated = await deflateCompressToBase64Url(json);
  if (deflated) {
    return `${baseUrl}?mode=student#z=${deflated}`;
  }

  const encoded = compressToURI(json);
  return `${baseUrl}?mode=student#v=${encoded}`;
}

/** Same words in the same order give the same id, so "외웠어요" checks stay with their own list. */
function fingerprintWords(vocabulary: VocabItem[]): string {
  const text = vocabulary.map((v) => v.word.trim().toLowerCase()).join('|');
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  }
  return `${vocabulary.length}-${hash.toString(36)}`;
}

function parseCompactJsonToSet(json: string): VocabSetData | null {
  try {
    const parsed = JSON.parse(json) as {
      t?: string;
      s?: string;
      g?: string;
      w?: string;
      c?: string;
      v?: Array<string[]>;
    };

    if (!Array.isArray(parsed.v) || parsed.v.length === 0) return null;

    const vocabulary: VocabItem[] = parsed.v.map((row, idx) => ({
      id: `shared-vocab-${idx + 1}`,
      word: row[0] ?? '',
      phonetic: row[1] ?? '',
      partOfSpeech: row[2] || '단어',
      meaning: row[3] ?? '',
      example: row[4] ?? '',
      exampleKorean: row[5] ?? '',
      englishDefinition: row[6] || undefined,
    }));

    return {
      ...DEFAULT_VOCAB_PRESET,
      id: `shared-vocab-set-${fingerprintWords(vocabulary)}`,
      title: parsed.t || '공유된 단어장',
      subtitle: parsed.s || '문장 속 필수 단어 & 숙어 마스터',
      targetGrade: parsed.g || '한국 중학교 2학년',
      sourceText: '',
      vocabulary,
      googleSheetWebhookUrl: parsed.w,
      classCode: parsed.c,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function parseSharedVocabFromUrlSync(): {
  isStudentEntry: boolean;
  data: VocabSetData;
} | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('p') === '1') {
      return {
        isStudentEntry: true,
        data: { ...DEFAULT_VOCAB_PRESET, id: 'shared-vocab-preset' },
      };
    }

    const lzToken = getHashParam('v') || getHashParam('s') || params.get('s');
    if (!lzToken) return null;

    const json = decompressFromURI(lzToken);
    if (!json) return null;

    const data = parseCompactJsonToSet(json);
    if (!data) return null;
    return { isStudentEntry: true, data };
  } catch {
    return null;
  }
}

export async function parseSharedVocabFromUrlAsync(): Promise<{
  isStudentEntry: boolean;
  data: VocabSetData;
} | null> {
  const syncResult = parseSharedVocabFromUrlSync();
  if (syncResult) return syncResult;

  try {
    const params = new URLSearchParams(window.location.search);

    // 1. Ultra-short ?id=XXXXXXXXX link (stored on dpaste.com)
    const shortId = params.get('id')?.trim();
    if (shortId && /^[A-Za-z0-9]{4,24}$/.test(shortId)) {
      const res = await fetch(`https://dpaste.com/${shortId}.txt`);
      if (res.ok) {
        const text = await res.text();
        const data = parseCompactJsonToSet(text);
        if (data) return { isStudentEntry: true, data };
      }
      return null;
    }

    // 2. Deflate-compressed #z=... or ?z=...
    const zToken = getHashParam('z') || params.get('z');
    if (!zToken) return null;

    const json = await deflateDecompressFromBase64Url(zToken);
    if (!json) return null;

    const data = parseCompactJsonToSet(json);
    if (!data) return null;
    return { isStudentEntry: true, data };
  } catch {
    return null;
  }
}
