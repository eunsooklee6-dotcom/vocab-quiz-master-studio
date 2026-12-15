import React, { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import type { VocabItem } from '../../types/vocab';
import { generateGradeExampleSentence } from '../../utils/exampleGenerator';

interface VocabEditorProps {
  vocabulary: VocabItem[];
  targetGrade?: string;
  onChangeVocabulary: (vocabulary: VocabItem[]) => void;
}

const POS_OPTIONS = [
  '명사',
  '동사',
  '형용사',
  '부사',
  '동사구',
  '숙어',
  '표현',
  '접속사',
  '전치사',
  '조동사구',
  '상관접속사',
  '명사구',
  '형용사구',
  '부사구',
  '단어',
];

export const VocabEditor: React.FC<VocabEditorProps> = ({
  vocabulary,
  targetGrade = '한국 중학교 2학년',
  onChangeVocabulary,
}) => {
  const [seedCounter, setSeedCounter] = useState(0);

  const updateItem = (id: string, patch: Partial<VocabItem>) => {
    onChangeVocabulary(
      vocabulary.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
  };

  const addItem = () => {
    const newItem: VocabItem = {
      id: `vocab-${Date.now()}`,
      word: '',
      phonetic: '',
      partOfSpeech: '동사',
      meaning: '',
      example: '',
      exampleKorean: '',
    };
    onChangeVocabulary([newItem, ...vocabulary]);
  };

  const deleteItem = (id: string) => {
    onChangeVocabulary(vocabulary.filter((v) => v.id !== id));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-white">
            추출된 단어 · 숙어 편집 ({vocabulary.length}개)
          </h3>
          <p className="text-xs md:text-sm text-slate-400">
            여기서 추가·수정한 단어들이 [단어 학습 & 퀴즈]의 플래시카드와 단어 퀴즈에 즉시 반영됩니다.
          </p>
        </div>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition shadow"
        >
          <Plus className="w-4 h-4" />
          <span>단어 추가</span>
        </button>
      </div>

      {vocabulary.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-slate-400">
          등록된 단어가 없습니다. 위에서 문장을 넣고 [단어 자동 추출]을 누르거나 [단어 추가]를 이용해 보세요.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {vocabulary.map((item, idx) => (
          <article
            key={item.id}
            className="rounded-2xl bg-slate-900/95 border border-slate-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-extrabold text-xs">
                  #{idx + 1}
                </span>
                <select
                  value={POS_OPTIONS.includes(item.partOfSpeech) ? item.partOfSpeech : '단어'}
                  onChange={(e) =>
                    updateItem(item.id, { partOfSpeech: e.target.value })
                  }
                  className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-bold text-slate-200 outline-none"
                >
                  {POS_OPTIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
                {!item.meaning.trim() && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                    뜻 입력 필요
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => deleteItem(item.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-bold text-xs transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>삭제</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  영어 단어 / 숙어
                </label>
                <input
                  type="text"
                  value={item.word}
                  onChange={(e) => updateItem(item.id, { word: e.target.value })}
                  placeholder="예: costume"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-sm font-bold text-white outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  발음 힌트 (선택)
                </label>
                <input
                  type="text"
                  value={item.phonetic ?? ''}
                  onChange={(e) =>
                    updateItem(item.id, { phonetic: e.target.value })
                  }
                  placeholder="예: [ˈkɑːstuːm] 코스튬"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-xs text-sky-200 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                한국어 뜻
              </label>
              <input
                type="text"
                value={item.meaning}
                onChange={(e) =>
                  updateItem(item.id, { meaning: e.target.value })
                }
                placeholder="예: 의상, 분장복"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-sm text-emerald-200 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-400">
                    문장 속 영어 예문
                  </label>
                  <button
                    type="button"
                    disabled={!item.word.trim()}
                    onClick={() => {
                      const nextSeed = seedCounter + 1;
                      setSeedCounter(nextSeed);
                      const example = generateGradeExampleSentence(
                        item,
                        targetGrade,
                        nextSeed
                      );
                      updateItem(item.id, { example, exampleKorean: '' });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-40 text-violet-300 text-[10px] font-bold transition"
                    title="선택한 학년에 맞는 새 예문 생성"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>학년 예문</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={item.example}
                  onChange={(e) =>
                    updateItem(item.id, { example: e.target.value })
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  예문 해석
                </label>
                <input
                  type="text"
                  value={item.exampleKorean}
                  onChange={(e) =>
                    updateItem(item.id, { exampleKorean: e.target.value })
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-300 outline-none"
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
