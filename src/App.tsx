import React, { useEffect, useState } from 'react';
import { DEFAULT_VOCAB_PRESET } from './data/defaultVocabPreset';
import type { AppMode, VocabSetData } from './types/vocab';
import { parseSharedVocabFromUrl } from './utils/shareLink';
import {
  loadVocabSetFromStorage,
  saveVocabSetToStorage,
} from './utils/vocabStorage';
import { TopNav } from './components/layout/TopNav';
import { ExtractMode } from './components/extract/ExtractMode';
import { VocabMode } from './components/vocab/VocabMode';

export const App: React.FC = () => {
  const [sharedInit] = useState(() => parseSharedVocabFromUrl());
  const [isStudentLinkMode] = useState<boolean>(() =>
    Boolean(sharedInit?.isStudentEntry)
  );
  const [mode, setMode] = useState<AppMode>(() =>
    sharedInit?.isStudentEntry ? 'learn' : 'extract'
  );
  const [vocabSet, setVocabSet] = useState<VocabSetData>(() =>
    sharedInit ? sharedInit.data : loadVocabSetFromStorage()
  );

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
      </main>
    </div>
  );
};

export default App;
