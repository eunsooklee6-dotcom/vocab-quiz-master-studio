export function buildVocabExtractPrompt(params: {
  title: string;
  targetGrade: string;
  sourceText: string;
  maxWords?: number;
}): string {
  const grade = params.targetGrade.trim() || '한국 중학교 2학년';
  const title = params.title.trim() || '문장 핵심 단어장';
  const count = params.maxWords ?? 20;
  const text =
    params.sourceText.trim() ||
    '[여기에 학습할 영어 문장(지문, 대화, 스크립트)을 붙여넣어 주세요]';

  return `너는 20년 경력의 한국 중·고등학교 영어 교육 전문가이자 어휘 교재 저자야.
아래 [학습 영어 문장]을 읽고, ${grade} 학생이 꼭 익혀야 할 **핵심 단어·숙어·구동사 ${count}개 내외(\`vocabulary\` 배열)**를 추출해줘.

[수업 정보]
- 단어장 제목: ${title}
- 학습 대상: ${grade}

[작성 규칙]
1. 반드시 아래 [학습 영어 문장] 안에 **실제로 등장하는 단어와 숙어**만 추출할 것.
2. 각 원소는 아래 필드를 반드시 포함할 것:
   - \`id\`: \`"vocab-01"\`, \`"vocab-02"\` ... 순서대로
   - \`word\`: 원형 영어 단어 또는 숙어 (예: \`"be supposed to"\`, \`"costume"\`)
   - \`phonetic\`: 발음기호 + 한국어 직관 발음 (예: \`"[ˈkɑːstuːm] 코스튬"\`)
   - \`partOfSpeech\`: 한국어 품사 (\`명사\`, \`동사\`, \`형용사\`, \`부사\`, \`동사구\`, \`숙어\`, \`표현\`, \`접속사\`)
   - \`meaning\`: 문맥에 맞는 핵심 한국어 뜻
   - \`englishDefinition\`: ${grade} 학생도 쉽게 이해할 수 있는 **짧고 쉬운 영영풀이** (어려운 사전식 표현 금지, 6~12단어 내외)
   - \`example\`: 위 [학습 영어 문장]에서 해당 단어가 쓰인 **실제 문장 원문 그대로**
   - \`exampleKorean\`: 그 예문의 자연스러운 한국어 해석
3. 다른 설명 없이 아래 JSON 스키마 규격에 100% 일치하는 **순수 JSON 코드블록 하나만** 출력할 것.

\`\`\`json
{
  "schemaVersion": "2.0",
  "title": "${title}",
  "subtitle": "문장 속 필수 단어 & 숙어 마스터",
  "targetGrade": "${grade}",
  "vocabulary": [
    {
      "id": "vocab-01",
      "word": "costume",
      "phonetic": "[ˈkɑːstuːm] 코스튬",
      "partOfSpeech": "명사",
      "meaning": "의상, 분장복",
      "example": "You're supposed to wear a costume.",
      "exampleKorean": "너 코스튬 입기로 되어 있었잖아."
    }
  ]
}
\`\`\`

[학습 영어 문장]
${text}`;
}
