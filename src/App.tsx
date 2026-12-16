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
import { DashboardMode } from './components/dashboard/DashboardMode';

export const App: React.FC = () => {
  const [sharedSync] = useState(() => parseSharedVocabFromUrlSync());
  const [isStudentLinkMode] = useState<boolean>(() => hasStudentShareParams());
  const [isDashboardOnlyMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return !hasStudentShareParams() && params.get('mode') === 'dashboard';
  });
  const [loadingShared, setLoadingShared] = useState<boolean>(
    () => isStudentLinkMode && !sharedSync
  );
  const [sharedError, setSharedError] = useState<boolean>(false);
  const [mode, setMode] = useState<AppMode>(() => {
    if (isStudentLinkMode) return 'learn';
    if (isDashboardOnlyMode) return 'dashboard';
    return 'extract';
  });
  const [vocabSet, setVocabSet] = useState<VocabSetData>(() =>
    sharedSync ? sharedSync.data : loadVocabSetFromStorage()
  );

  useEffect(() => {
    if (!isStudentLinkMode || sharedSync) return;
    let cancelled = false;
    parseSharedVocabFromUrlAsync()
      .then((res) => {
        if (cancelled) return;
        if (res) {
          setVocabSet(res.data);
        } else {
          setSharedError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setSharedError(true);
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
        isDashboardOnlyMode={isDashboardOnlyMode}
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
        ) : sharedError ? (
          <div className="max-w-xl mx-auto my-20 p-8 rounded-3xl bg-slate-900 border border-rose-500/40 text-center space-y-3">
            <div className="text-lg font-extrabold text-rose-300">
              공유 링크에서 단어장을 불러오지 못했습니다
            </div>
            <p className="text-xs md:text-sm text-slate-400">
              링크 일부가 잘렸거나 형식이 올바르지 않습니다. 선생님께 공유 링크를 다시 받아 열어 주세요.
            </p>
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
            {!isStudentLinkMode && mode === 'dashboard' && (
              <DashboardMode webhookUrl={vocabSet.googleSheetWebhookUrl} />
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
