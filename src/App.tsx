import React, { useEffect, useState } from 'react';
import { DEFAULT_VOCAB_PRESET } from './data/defaultVocabPreset';
import type { AppMode, VocabSetData } from './types/vocab';
import {
  hasStudentShareParams,
  parseSharedVocabFromUrlAsync,
  parseSharedVocabFromUrlSync,
} from './utils/shareLink';
import {
  loadVocabSetFromStorage,
  saveVocabSetToStorage,
} from './utils/vocabStorage';
import { TopNav } from './components/layout/TopNav';
import { ExtractMode } from './components/extract/ExtractMode';
import { VocabMode } from './components/vocab/VocabMode';

export const App: React.FC = () => {
  const [sharedSync] = useState(() => parseSharedVocabFromUrlSync());
  const [isStudentLinkMode] = useState<boolean>(() => hasStudentShareParams());
  const [loadingShared, setLoadingShared] = useState<boolean>(
    () => isStudentLinkMode && !sharedSync
  );
  const [mode, setMode] = useState<AppMode>(() =>
    isStudentLinkMode ? 'learn' : 'extract'
  );
  const [vocabSet, setVocabSet] = useState<VocabSetData>(() =>
    sharedSync ? sharedSync.data : loadVocabSetFromStorage()
  );

  useEffect(() => {
    if (!isStudentLinkMode || sharedSync) return;
    let cancelled = false;
    parseSharedVocabFromUrlAsync()
      .then((res) => {
        if (!cancelled && res) {
          setVocabSet(res.data);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingShared(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isStudentLinkMode, sharedSync]);

  useEffect(() => {
    if (!isStudentLinkMode) {
      saveVocabSetToStorage(vocabSet);
    }
  }, [vocabSet, isStudentLinkMode]);

  const handleResetPreset = () => {
    setVocabSet({
      ...DEFAULT_VOCAB_PRESET,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        mode={mode}
        setTitle={vocabSet.title}
        vocabCount={vocabSet.vocabulary.length}
        isStudentLinkMode={isStudentLinkMode}
        onChangeMode={setMode}
      />

      <main className="flex-1">
        {loadingShared ? (
          <div className="max-w-xl mx-auto my-20 p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <div className="text-lg font-extrabold text-emerald-300">
              단어장을 불러오는 중입니다...
            </div>
            <p className="text-xs text-slate-400">잠시만 기다려 주세요.</p>
          </div>
        ) : (
          <>
            {!isStudentLinkMode && mode === 'extract' && (
              <ExtractMode
                vocabSet={vocabSet}
                onUpdateVocabSet={setVocabSet}
                onResetPreset={handleResetPreset}
                onStartLearning={() => setMode('learn')}
              />
            )}
            {(isStudentLinkMode || mode === 'learn') && (
              <VocabMode
                vocabSet={vocabSet}
                onGoToExtract={
                  isStudentLinkMode ? undefined : () => setMode('extract')
                }
              />
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default App;
