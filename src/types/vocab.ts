export type AppMode = 'extract' | 'learn' | 'dashboard';

export interface VocabItem {
  id: string;
  /** Target English word or idiom */
  word: string;
  /** Optional phonetic / intuitive pronunciation hint */
  phonetic?: string;
  /** Part of speech in Korean, e.g. "명사", "동사", "동사구", "형용사", "숙어" */
  partOfSpeech: string;
  /** Korean meaning */
  meaning: string;
  /** Optional English-English definition for 영영풀이 quiz */
  englishDefinition?: string;
  /** Real sentence from the input text using the word */
  example: string;
  /** Korean translation of the example sentence */
  exampleKorean: string;
}

export interface VocabSetData {
  schemaVersion: '2.0';
  id: string;
  title: string;
  subtitle: string;
  targetGrade: string;
  /** Raw English sentences/text pasted by the user */
  sourceText: string;
  /** Extracted & edited vocabulary items */
  vocabulary: VocabItem[];
  /** Optional Google Apps Script webhook for vocab quiz certification */
  googleSheetWebhookUrl?: string;
  classCode?: string;
  updatedAt: string;
}
