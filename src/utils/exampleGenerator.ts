import type { VocabItem } from '../types/vocab';

export type GradeLevelKey =
  | 'elem'
  | 'm1'
  | 'm2'
  | 'm3'
  | 'h1'
  | 'h23';

export const GRADE_LEVEL_OPTIONS: Array<{
  key: GradeLevelKey;
  label: string;
  description: string;
}> = [
  { key: 'elem', label: '초등 고학년 (5~6학년)', description: '짧고 쉬운 현재·can 문장' },
  { key: 'm1', label: '한국 중학교 1학년', description: '기초 시제·be going to·접속사' },
  { key: 'm2', label: '한국 중학교 2학년', description: 'to부정사·동명사·조건절·비교급' },
  { key: 'm3', label: '한국 중학교 3학년', description: '현재완료·관계대명사·수동태' },
  { key: 'h1', label: '한국 고등학교 1학년', description: '복합문·분사·논리적 문맥' },
  { key: 'h23', label: '한국 고등학교 2~3학년', description: '수능형 심화·추상 문맥' },
];

export function resolveGradeKey(targetGrade: string): GradeLevelKey {
  const g = targetGrade.trim();
  if (/초등|초[456]/.test(g)) return 'elem';
  if (/중\s*1|중학교\s*1/.test(g)) return 'm1';
  if (/중\s*3|중학교\s*3/.test(g)) return 'm3';
  if (/고\s*1|고등학교\s*1/.test(g)) return 'h1';
  if (/고\s*[23]|고등학교\s*[23]|수능/.test(g)) return 'h23';
  return 'm2';
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function normalizePhraseForVerbSlot(word: string): string {
  const w = word.trim();
  if (/^be\s+/i.test(w)) {
    return w;
  }
  return w;
}

function conjugateBePhrase(word: string, subject: 'I' | 'You' | 'She' | 'They'): string {
  const rest = word.replace(/^be\s+/i, '');
  if (subject === 'I') return `am ${rest}`;
  if (subject === 'She') return `is ${rest}`;
  return `are ${rest}`;
}

/**
 * Generates a natural English example sentence containing `item.word`
 * tailored to the selected Korean school grade level.
 */
export function generateGradeExampleSentence(
  item: VocabItem,
  targetGrade: string,
  seed = 0
): string {
  const word = item.word.trim();
  if (!word) return '';

  const grade = resolveGradeKey(targetGrade);
  const pos = item.partOfSpeech.trim();
  const isBePhrase = /^be\s+/i.test(word);

  // Special handling for "be ..." idioms (e.g. be supposed to, be able to)
  if (isBePhrase) {
    const subj = pick(['You', 'She', 'They', 'I'] as const, seed);
    const conj = conjugateBePhrase(word, subj);
    const tailByGrade: Record<GradeLevelKey, string[]> = {
      elem: [`${subj} ${conj} finish your homework first.`],
      m1: [`${subj} ${conj} bring your notebook to class tomorrow.`],
      m2: [`${subj} ${conj} follow the safety rules during the trip.`],
      m3: [`According to the notice, ${subj.toLowerCase()} ${conj} submit the form by Friday.`],
      h1: [`In this program, ${subj.toLowerCase()} ${conj} participate in group discussions actively.`],
      h23: [`Under the new policy, ${subj.toLowerCase()} ${conj} evaluate the results objectively.`],
    };
    return pick(tailByGrade[grade], seed);
  }

  // Noun / Noun phrase
  if (pos === '명사' || pos === '명사구') {
    const templates: Record<GradeLevelKey, string[]> = {
      elem: [
        `I saw a ${word} at school today.`,
        `This ${word} is very nice.`,
        `Can you show me the ${word}?`,
      ],
      m1: [
        `My teacher talked about the ${word} in class.`,
        `We learned a new ${word} during the lesson.`,
        `She found an interesting ${word} in the book.`,
      ],
      m2: [
        `It is helpful to know the meaning of this ${word}.`,
        `When you read the story, pay attention to the ${word}.`,
        `Everyone was surprised by the ${word} in the news.`,
      ],
      m3: [
        `The ${word} that we discussed yesterday became very popular.`,
        `Have you ever thought about how important a ${word} can be?`,
        `This article explains the ${word} in a clear way.`,
      ],
      h1: [
        `Understanding the ${word} helps us see the bigger picture.`,
        `The ${word} mentioned in the passage plays a key role in the story.`,
        `Experts emphasized the value of the ${word} in modern society.`,
      ],
      h23: [
        `Analyzing the ${word} carefully allows readers to grasp the author's intention.`,
        `A deeper understanding of the ${word} is essential for solving complex problems.`,
        `The ${word} reflects how rapidly social values have shifted over time.`,
      ],
    };
    return pick(templates[grade], seed);
  }

  // Adjective / Adjective phrase
  if (pos === '형용사' || pos === '형용사구') {
    const templates: Record<GradeLevelKey, string[]> = {
      elem: [
        `The puppy looks very ${word}.`,
        `Today's game was really ${word}.`,
        `My sister is always ${word}.`,
      ],
      m1: [
        `The movie we watched last night was ${word}.`,
        `I felt ${word} when I heard the good news.`,
        `That idea sounds very ${word} to me.`,
      ],
      m2: [
        `She became more ${word} after practicing every day.`,
        `It is ${word} to keep your promise with friends.`,
        `He looked ${word} enough to finish the race.`,
      ],
      m3: [
        `The solution that they suggested was surprisingly ${word}.`,
        `People who stay ${word} often handle stress better.`,
        `This museum is famous for its ${word} collection.`,
      ],
      h1: [
        `Remaining ${word} in difficult situations requires steady effort.`,
        `The speaker made a ${word} point about environmental protection.`,
        `Although the task seemed ${word}, the team completed it on time.`,
      ],
      h23: [
        `It is crucial to maintain a ${word} perspective when evaluating new evidence.`,
        `The researcher's ${word} approach led to a breakthrough in the study.`,
        `What makes the theory ${word} is its ability to explain diverse phenomena.`,
      ],
    };
    return pick(templates[grade], seed);
  }

  // Adverb / Adverbial phrase
  if (pos === '부사' || pos === '부사구') {
    const templates: Record<GradeLevelKey, string[]> = {
      elem: [
        `She speaks English ${word}.`,
        `Please open the box ${word}.`,
      ],
      m1: [
        `He finished his homework ${word} before dinner.`,
        `The train arrived ${word} at the station.`,
      ],
      m2: [
        `If you listen ${word}, you can catch every word.`,
        `The weather changed ${word} in the afternoon.`,
      ],
      m3: [
        `The project was ${word} completed thanks to everyone's help.`,
        `She has ${word} improved her presentation skills this semester.`,
      ],
      h1: [
        `Technology has ${word} transformed the way people communicate.`,
        `The team responded ${word} to the unexpected challenge.`,
      ],
      h23: [
        `Economic conditions have ${word} influenced consumer behavior in recent years.`,
        `The author ${word} illustrates the contrast between tradition and innovation.`,
      ],
    };
    return pick(templates[grade], seed);
  }

  // Conjunction / Preposition
  if (pos === '접속사' || pos === '전치사') {
    const templates: Record<GradeLevelKey, string[]> = {
      elem: [`We stayed inside ${word} the rain.`],
      m1: [`I will call you ${word} I get home.`],
      m2: [`${word.charAt(0).toUpperCase() + word.slice(1)} it was late, they kept working.`],
      m3: [`Many students succeeded ${word} the support of their teachers.`],
      h1: [`${word.charAt(0).toUpperCase() + word.slice(1)} the data was limited, the conclusion remained clear.`],
      h23: [`${word.charAt(0).toUpperCase() + word.slice(1)} recent findings, early habits strongly shape lifelong learning.`],
    };
    return pick(templates[grade], seed);
  }

  // Default: Verb / Phrasal verb / Idiom / Expression
  const v = normalizePhraseForVerbSlot(word);
  const templates: Record<GradeLevelKey, string[]> = {
    elem: [
      `I can ${v} with my friends.`,
      `Let's ${v} together after school.`,
      `We like to ${v} on weekends.`,
    ],
    m1: [
      `I am going to ${v} this weekend.`,
      `She wants to ${v} in her free time.`,
      `We should ${v} carefully before we start.`,
    ],
    m2: [
      `It is important to ${v} when you work in a team.`,
      `If you ${v} every day, you will see great results.`,
      `My teacher asked us to ${v} the main idea.`,
    ],
    m3: [
      `Have you ever tried to ${v} something new by yourself?`,
      `The students who ${v} regularly usually feel more confident.`,
      `We have learned how to ${v} through this activity.`,
    ],
    h1: [
      `Learning how to ${v} effectively is a valuable skill for high school students.`,
      `By choosing to ${v}, you can improve both your focus and creativity.`,
      `Researchers encourage young people to ${v} in daily life.`,
    ],
    h23: [
      `Developing the ability to ${v} critically enables individuals to make wiser decisions.`,
      `When faced with uncertainty, leaders must ${v} based on reliable evidence.`,
      `The study demonstrates how consistently people ${v} under changing circumstances.`,
    ],
  };
  return pick(templates[grade], seed);
}

async function translateSentenceEnToKo(text: string): Promise<string> {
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

/**
 * Generates grade-appropriate example sentences for all vocabulary items
 * and translates them into Korean when online.
 */
export async function generateGradeExamplesForList(
  items: VocabItem[],
  targetGrade: string,
  onProgress?: (done: number, total: number) => void
): Promise<VocabItem[]> {
  const result: VocabItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const example = generateGradeExampleSentence(item, targetGrade, i);
    const exampleKorean = example ? await translateSentenceEnToKo(example) : '';
    result.push({
      ...item,
      example,
      exampleKorean,
    });
    onProgress?.(i + 1, items.length);
  }
  return result;
}
