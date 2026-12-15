import type { VocabSetData } from '../types/vocab';
import { DEFAULT_GOOGLE_SHEET_WEBHOOK_URL } from '../utils/googleSheets';

export const DEFAULT_VOCAB_PRESET: VocabSetData = {
  schemaVersion: '2.0',
  id: 'personality-vocab-25',
  title: '성격 · 태도 핵심 어휘 25',
  subtitle: '문장 속 필수 단어 & 숙어 마스터',
  targetGrade: '한국 중학교 2학년',
  googleSheetWebhookUrl: DEFAULT_GOOGLE_SHEET_WEBHOOK_URL,
  sourceText: `The main character in the novel never gives up on his dream.
Although they are twins, they have completely different personalities.
Staying positive helps you handle difficult situations much better.
She plays an active role in the school volunteer club.
Even after a long practice, the young players still looked energetic.
The students were eager to hear the results of the science contest.
His cheerful smile always makes everyone around him feel comfortable.
It was a bold decision to start a new business at such a young age.
After practicing for weeks, she felt confident about her speech.
The chef cooked the beef slowly until it became soft and tender.
It was very generous of him to donate half of his prize money.
A gentle breeze blew through the open window in the morning.
Some people are very sensitive to sudden changes in the weather.
It is important to be polite when you speak to people you have just met.
Every member is responsible for keeping the classroom clean.
Because he is a diligent student, he never misses a single assignment.
The small town is an attractive place for people who love nature.
Children are naturally curious about how things work in the world.
You need to set a realistic goal that you can actually achieve.
Lack of sleep can have a negative effect on your memory and focus.
It seemed odd that nobody answered the phone in the middle of the day.
It is considered rude to look at your phone while someone is talking to you.
Looking back, I realize it was a silly mistake that I could have avoided.
Do not be a passive listener; ask questions during the class.
He realized that it was selfish to think only about his own comfort.`,
  vocabulary: [
    {
      id: 'vocab-01',
      word: 'character',
      phonetic: '[ˈkærəktər] 캐릭터',
      partOfSpeech: '명사',
      meaning: '등장인물',
      example: 'The main character in the novel never gives up on his dream.',
      exampleKorean: '그 소설의 주인공은 결코 자신의 꿈을 포기하지 않는다.',
    },
    {
      id: 'vocab-02',
      word: 'personality',
      phonetic: '[ˌpɜːrsəˈnæləti] 퍼스낼러티',
      partOfSpeech: '명사',
      meaning: '성격, 개성',
      example: 'Although they are twins, they have completely different personalities.',
      exampleKorean: '그들은 쌍둥이지만 성격이 완전히 다르다.',
    },
    {
      id: 'vocab-03',
      word: 'positive',
      phonetic: '[ˈpɑːzətɪv] 파저티브',
      partOfSpeech: '형용사',
      meaning: '긍정적인',
      example: 'Staying positive helps you handle difficult situations much better.',
      exampleKorean: '긍정적인 태도를 유지하면 어려운 상황을 훨씬 더 잘 다룰 수 있다.',
    },
    {
      id: 'vocab-04',
      word: 'active',
      phonetic: '[ˈæktɪv] 액티브',
      partOfSpeech: '형용사',
      meaning: '적극적인, 활발한',
      example: 'She plays an active role in the school volunteer club.',
      exampleKorean: '그녀는 학교 봉사 동아리에서 적극적인 역할을 한다.',
    },
    {
      id: 'vocab-05',
      word: 'energetic',
      phonetic: '[ˌenərˈdʒetɪk] 에너제틱',
      partOfSpeech: '형용사',
      meaning: '활기찬, 힘이 넘치는',
      example: 'Even after a long practice, the young players still looked energetic.',
      exampleKorean: '긴 연습 후에도 어린 선수들은 여전히 활기차 보였다.',
    },
    {
      id: 'vocab-06',
      word: 'eager',
      phonetic: '[ˈiːɡər] 이거',
      partOfSpeech: '형용사',
      meaning: '간절히 바라는, 열망하는 (be eager to: 몹시 ~하고 싶어 하다)',
      example: 'The students were eager to hear the results of the science contest.',
      exampleKorean: '학생들은 과학 대회 결과를 몹시 듣고 싶어 했다.',
    },
    {
      id: 'vocab-07',
      word: 'cheerful',
      phonetic: '[ˈtʃɪrfl] 치어풀',
      partOfSpeech: '형용사',
      meaning: '쾌활한, 밝은',
      example: 'His cheerful smile always makes everyone around him feel comfortable.',
      exampleKorean: '그의 밝은 미소는 언제나 주변 사람들을 편안하게 만들어 준다.',
    },
    {
      id: 'vocab-08',
      word: 'bold',
      phonetic: '[boʊld] 보울드',
      partOfSpeech: '형용사',
      meaning: '대담한, 과감한',
      example: 'It was a bold decision to start a new business at such a young age.',
      exampleKorean: '그렇게 어린 나이에 새 사업을 시작한 것은 대담한 결정이었다.',
    },
    {
      id: 'vocab-09',
      word: 'confident',
      phonetic: '[ˈkɑːnfɪdənt] 칸피던트',
      partOfSpeech: '형용사',
      meaning: '자신감 있는',
      example: 'After practicing for weeks, she felt confident about her speech.',
      exampleKorean: '몇 주 동안 연습한 후, 그녀는 자신의 연설에 자신감을 느꼈다.',
    },
    {
      id: 'vocab-10',
      word: 'tender',
      phonetic: '[ˈtendər] 텐더',
      partOfSpeech: '형용사',
      meaning: '(고기가) 연한, 부드러운',
      example: 'The chef cooked the beef slowly until it became soft and tender.',
      exampleKorean: '요리사는 소고기가 부드럽고 연해질 때까지 천천히 익혔다.',
    },
    {
      id: 'vocab-11',
      word: 'generous',
      phonetic: '[ˈdʒenərəs] 제너러스',
      partOfSpeech: '형용사',
      meaning: '너그러운, 후한',
      example: 'It was very generous of him to donate half of his prize money.',
      exampleKorean: '그가 상금의 절반을 기부한 것은 정말 너그러운 일이었다.',
    },
    {
      id: 'vocab-12',
      word: 'gentle',
      phonetic: '[ˈdʒentl] 젠틀',
      partOfSpeech: '형용사',
      meaning: '(바람 등이) 부드러운, 약한',
      example: 'A gentle breeze blew through the open window in the morning.',
      exampleKorean: '아침에 열린 창문으로 부드러운 산들바람이 불어 들어왔다.',
    },
    {
      id: 'vocab-13',
      word: 'sensitive',
      phonetic: '[ˈsensətɪv] 센서티브',
      partOfSpeech: '형용사',
      meaning: '민감한 (be sensitive to: ~에 민감하다)',
      example: 'Some people are very sensitive to sudden changes in the weather.',
      exampleKorean: '어떤 사람들은 갑작스러운 날씨 변화에 매우 민감하다.',
    },
    {
      id: 'vocab-14',
      word: 'polite',
      phonetic: '[pəˈlaɪt] 펄라이트',
      partOfSpeech: '형용사',
      meaning: '예의 바른, 공손한',
      example: 'It is important to be polite when you speak to people you have just met.',
      exampleKorean: '처음 만난 사람과 이야기할 때는 예의 바르게 행동하는 것이 중요하다.',
    },
    {
      id: 'vocab-15',
      word: 'responsible',
      phonetic: '[rɪˈspɑːnsəbl] 리스판서블',
      partOfSpeech: '형용사',
      meaning: '책임이 있는 (be responsible for: ~에 책임이 있다)',
      example: 'Every member is responsible for keeping the classroom clean.',
      exampleKorean: '모든 구성원은 교실을 깨끗하게 유지할 책임이 있다.',
    },
    {
      id: 'vocab-16',
      word: 'diligent',
      phonetic: '[ˈdɪlɪdʒənt] 딜리전트',
      partOfSpeech: '형용사',
      meaning: '성실한, 부지런한',
      example: 'Because he is a diligent student, he never misses a single assignment.',
      exampleKorean: '그는 성실한 학생이라서 과제를 단 하나도 빠뜨리지 않는다.',
    },
    {
      id: 'vocab-17',
      word: 'attractive',
      phonetic: '[əˈtræktɪv] 어트랙티브',
      partOfSpeech: '형용사',
      meaning: '매력적인',
      example: 'The small town is an attractive place for people who love nature.',
      exampleKorean: '그 작은 마을은 자연을 사랑하는 사람들에게 매력적인 곳이다.',
    },
    {
      id: 'vocab-18',
      word: 'curious',
      phonetic: '[ˈkjʊriəs] 큐리어스',
      partOfSpeech: '형용사',
      meaning: '호기심이 많은 (be curious about: ~에 대해 궁금해하다)',
      example: 'Children are naturally curious about how things work in the world.',
      exampleKorean: '아이들은 원래 세상의 것들이 어떻게 작동하는지 궁금해한다.',
    },
    {
      id: 'vocab-19',
      word: 'realistic',
      phonetic: '[ˌriːəˈlɪstɪk] 리얼리스틱',
      partOfSpeech: '형용사',
      meaning: '현실적인',
      example: 'You need to set a realistic goal that you can actually achieve.',
      exampleKorean: '실제로 달성할 수 있는 현실적인 목표를 세워야 한다.',
    },
    {
      id: 'vocab-20',
      word: 'negative',
      phonetic: '[ˈneɡətɪv] 네거티브',
      partOfSpeech: '형용사',
      meaning: '부정적인, 나쁜 (have a negative effect on: ~에 나쁜 영향을 미치다)',
      example: 'Lack of sleep can have a negative effect on your memory and focus.',
      exampleKorean: '수면 부족은 기억력과 집중력에 나쁜 영향을 미칠 수 있다.',
    },
    {
      id: 'vocab-21',
      word: 'odd',
      phonetic: '[ɑːd] 아드',
      partOfSpeech: '형용사',
      meaning: '이상한, 특이한',
      example: 'It seemed odd that nobody answered the phone in the middle of the day.',
      exampleKorean: '한낮에 아무도 전화를 받지 않는 것이 이상해 보였다.',
    },
    {
      id: 'vocab-22',
      word: 'rude',
      phonetic: '[ruːd] 루드',
      partOfSpeech: '형용사',
      meaning: '무례한, 버릇없는',
      example: 'It is considered rude to look at your phone while someone is talking to you.',
      exampleKorean: '누군가 나에게 말하고 있을 때 휴대폰을 보는 것은 무례한 행동으로 여겨진다.',
    },
    {
      id: 'vocab-23',
      word: 'silly',
      phonetic: '[ˈsɪli] 실리',
      partOfSpeech: '형용사',
      meaning: '어리석은, 바보 같은',
      example: 'Looking back, I realize it was a silly mistake that I could have avoided.',
      exampleKorean: '돌이켜 보니, 그것은 내가 피할 수 있었던 어리석은 실수였다는 것을 깨닫는다.',
    },
    {
      id: 'vocab-24',
      word: 'passive',
      phonetic: '[ˈpæsɪv] 패시브',
      partOfSpeech: '형용사',
      meaning: '수동적인, 소극적인',
      example: 'Do not be a passive listener; ask questions during the class.',
      exampleKorean: '수동적인 청자가 되지 말고, 수업 중에 질문을 해라.',
    },
    {
      id: 'vocab-25',
      word: 'selfish',
      phonetic: '[ˈselfɪʃ] 셀피시',
      partOfSpeech: '형용사',
      meaning: '이기적인',
      example: 'He realized that it was selfish to think only about his own comfort.',
      exampleKorean: '그는 자신의 편안함만 생각하는 것이 이기적이라는 것을 깨달았다.',
    },
  ],
  updatedAt: '2026-12-15T08:37:00.000Z',
};
