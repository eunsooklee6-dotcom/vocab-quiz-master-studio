// Speech synthesis + dictionary MP3 pronunciation helper.
// Designed for iOS Safari & KakaoTalk in-app browser compatibility:
// 1. Always invokes speechSynthesis.speak() or audio.play() synchronously
//    within the user gesture call stack (no setTimeout / voiceschanged wait).
// 2. Resumes paused speechSynthesis and safely cancels prior utterances.
// 3. Uses cached https MP3 audio from api.dictionaryapi.dev for single English
//    words (prefetched in background, and also used as TTS error fallback).

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeUtteranceText = '';
let activeUtteranceStartedAt = 0;

let activeAudio: HTMLAudioElement | null = null;
const wordAudioUrlCache = new Map<string, string | null>();
const inFlightAudioFetches = new Map<string, Promise<string | null>>();

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // Ignore getVoices errors in restricted WebViews
  }
  return cachedVoices;
}

// Pre-cache voices on module load (never block speak() waiting for this)
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

function pickEnglishVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  return (
    voices.find(
      (v) => v.lang === 'en-US' && /Samantha|Google US|Natural/i.test(v.name)
    ) ||
    voices.find((v) => v.lang.startsWith('en-US')) ||
    voices.find((v) => v.lang.startsWith('en'))
  );
}

export function isSingleEnglishWord(text: string): boolean {
  const trimmed = text.trim();
  return /^[a-zA-Z]+(?:-[a-zA-Z]+)?$/.test(trimmed);
}

function normalizeAudioUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  if (!normalized.startsWith('https://')) return null;
  return normalized;
}

export function extractDictionaryAudioUrl(data: unknown): string | null {
  if (!Array.isArray(data)) return null;
  const candidates: string[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const phonetics = (entry as { phonetics?: unknown }).phonetics;
    if (!Array.isArray(phonetics)) continue;
    for (const item of phonetics) {
      if (!item || typeof item !== 'object') continue;
      const url = normalizeAudioUrl((item as { audio?: unknown }).audio);
      if (url) candidates.push(url);
    }
  }
  if (candidates.length === 0) return null;
  return (
    candidates.find((u) => /[-_]us\.mp3(?:\?|$)/i.test(u)) ||
    candidates.find((u) => /\.mp3(?:\?|$)/i.test(u)) ||
    candidates[0]
  );
}

export function prefetchWordAudio(word: string): Promise<string | null> {
  if (typeof window === 'undefined' || !isSingleEnglishWord(word)) {
    return Promise.resolve(null);
  }
  const key = word.trim().toLowerCase();
  if (wordAudioUrlCache.has(key)) {
    return Promise.resolve(wordAudioUrlCache.get(key) ?? null);
  }
  const existing = inFlightAudioFetches.get(key);
  if (existing) return existing;

  const req = fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`
  )
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const url = extractDictionaryAudioUrl(data);
      wordAudioUrlCache.set(key, url);
      return url;
    })
    .catch(() => {
      // Do not permanently poison cache on transient network error
      return null;
    })
    .finally(() => {
      inFlightAudioFetches.delete(key);
    });

  inFlightAudioFetches.set(key, req);
  return req;
}

function stopActiveAudio(): void {
  if (!activeAudio) return;
  try {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  } catch {
    // Ignore audio stop errors
  }
  activeAudio = null;
}

function playMp3Url(
  url: string,
  rate: number,
  onFallback?: () => void
): void {
  stopActiveAudio();
  let fellBack = false;
  const triggerFallback = () => {
    if (fellBack) return;
    fellBack = true;
    onFallback?.();
  };

  try {
    const audio = new Audio(url);
    audio.preload = 'auto';
    // Keep natural 1.0x speed for normal word taps; slow down for "천천히 듣기"
    audio.playbackRate = rate < 0.8 ? Math.max(0.6, rate) : 1.0;
    activeAudio = audio;

    audio.onended = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
    };
    audio.onerror = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      triggerFallback();
    };

    const playResult = audio.play();
    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch(() => {
        if (activeAudio === audio) {
          activeAudio = null;
        }
        triggerFallback();
      });
    }
  } catch {
    triggerFallback();
  }
}

function speakWithTts(
  text: string,
  rate: number,
  onTtsError?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onTtsError?.();
    return;
  }

  try {
    const synth = window.speechSynthesis;

    // Resume if browser left synthesis in paused state (common on iOS Safari)
    if (synth.paused) {
      synth.resume();
    }

    const isSameStillSpeaking =
      synth.speaking &&
      activeUtteranceText === text &&
      Date.now() - activeUtteranceStartedAt < 4000;

    if (isSameStillSpeaking) {
      return;
    }

    // Cancel any different/stale speech and immediately call speak() without setTimeout
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }

    const voices = refreshVoices();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = rate;
    const preferred = pickEnglishVoice(voices);
    if (preferred) {
      utter.voice = preferred;
    }

    activeUtterance = utter;
    activeUtteranceText = text;
    activeUtteranceStartedAt = Date.now();

    utter.onend = () => {
      if (activeUtterance === utter) {
        activeUtterance = null;
        activeUtteranceText = '';
      }
    };

    utter.onerror = (ev) => {
      if (activeUtterance === utter) {
        activeUtterance = null;
        activeUtteranceText = '';
      }
      // Ignore intentional cancellations triggered by a new tap
      const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
      if (errCode !== 'canceled' && errCode !== 'interrupted') {
        onTtsError?.();
      }
    };

    if (synth.paused) {
      synth.resume();
    }
    synth.speak(utter);
  } catch {
    onTtsError?.();
  }
}

/**
 * Speaks an English word or sentence synchronously inside a user tap/click handler.
 * - Single English word: uses cached dictionaryapi.dev MP3 synchronously if ready
 *   (falling back to TTS on playback error), otherwise speaks immediately via TTS
 *   while prefetching the MP3 for subsequent taps and TTS error fallback.
 * - Example sentences / multi-word idioms: speaks immediately via Web Speech TTS.
 */
export function speakEnglish(text: string, rate = 0.88): void {
  if (typeof window === 'undefined') return;
  const cleaned = text.trim();
  if (!cleaned) return;

  stopActiveAudio();

  if (isSingleEnglishWord(cleaned)) {
    const key = cleaned.toLowerCase();
    const cachedUrl = wordAudioUrlCache.get(key);

    if (cachedUrl) {
      if ('speechSynthesis' in window) {
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
      }
      playMp3Url(cachedUrl, rate, () => {
        speakWithTts(cleaned, rate);
      });
      return;
    }

    if (!wordAudioUrlCache.has(key)) {
      const fetchPromise = prefetchWordAudio(key);
      speakWithTts(cleaned, rate, () => {
        fetchPromise.then((url) => {
          if (url) {
            playMp3Url(url, rate);
          }
        });
      });
      return;
    }
  }

  speakWithTts(cleaned, rate);
}
