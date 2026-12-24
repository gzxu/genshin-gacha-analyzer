import React, { useContext, useEffect, useState, FC } from 'react';
import { message, Spin } from 'antd';
import { TParsedData } from 'types';
import { clearGlobalCache } from './CacheContext';
import {
  clearGachaData,
  InvalidGachaDataError,
  loadGachaData,
  saveGachaData,
} from 'utils/gachaStorage';
import { currentPage, navigate, Page } from 'utils/site';

type Session = {
  page: Page;
  saved?: { data: TParsedData; updatedAt: number };
  // 写入失败时，本次分析与上次成功保存的记录可以不同。
  current?: TParsedData;
  storageError?: string;
};

type GlobalContextType = {
  page: Page;
  parsedData: TParsedData;
  saved?: Session['saved'];
  storageError?: string;
  isVertical: boolean;
  busy: boolean;
  analyze: (data: TParsedData) => Promise<void>;
  resume: () => void;
  returnHome: () => void;
  clearData: () => Promise<void>;
};

const GlobalContext = React.createContext<GlobalContextType | null>(null);

export function useGlobalContext() {
  const value = useContext(GlobalContext);
  if (!value) throw new Error('Missing GlobalContextProvider');
  return value;
}

function resolvePage(hasData: boolean): Page {
  if (currentPage() === 'load') return 'load';
  if (hasData) return 'show';
  navigate('load', true);
  message.info('没有可恢复的分析记录，请导入抽卡记录。');
  return 'load';
}

function isPortrait() {
  return document.body.clientHeight > document.body.clientWidth;
}

export const GlobalContextProvider: FC = function ({ children }) {
  const [session, setSession] = useState<Session>();
  const [busy, setBusy] = useState(false);
  const [isVertical, setVertical] = useState(isPortrait);

  useEffect(() => {
    const resize = () => setVertical(isPortrait());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      let saved: Session['saved'];
      let storageError: string | undefined;
      try {
        saved = await loadGachaData();
      } catch (error) {
        storageError = error instanceof InvalidGachaDataError
          ? error.message
          : '无法读取本地数据。仍可导入文件进行分析，请保留原始文件。';
      }
      if (cancelled) return;
      setSession({ page: resolvePage(!!saved), saved, current: saved?.data, storageError });
    }
    restore();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!session) return;
    const syncPage = () => setSession({ ...session, page: resolvePage(!!session.current) });
    window.addEventListener('popstate', syncPage);
    return () => window.removeEventListener('popstate', syncPage);
  }, [session]);

  if (!session) {
    return <Spin style={{ display: 'block', marginTop: 80 }} tip='正在读取本地记录…' />;
  }

  const { page, current, saved, storageError } = session;

  async function analyze(data: TParsedData) {
    setBusy(true);
    let next: Session;
    try {
      const updatedAt = await saveGachaData(data);
      next = { page: 'show', current: data, saved: { data, updatedAt } };
    } catch {
      next = { page: 'show', current: data, saved, storageError };
      message.warning('无法保存本次记录。你仍可继续分析，刷新或关闭页面后将丢失本次导入。', 8);
    }
    clearGlobalCache();
    navigate('show');
    setSession(next);
    setBusy(false);
  }

  function resume() {
    if (!saved) return;
    if (current !== saved.data) clearGlobalCache();
    navigate('show');
    setSession({ page: 'show', current: saved.data, saved });
  }

  function returnHome() {
    navigate('load');
    setSession({ page: 'load', current, saved, storageError });
  }

  async function clearData() {
    setBusy(true);
    try {
      await clearGachaData();
    } catch {
      message.error('清除失败，请检查浏览器的存储权限后重试。');
      setBusy(false);
      return;
    }
    clearGlobalCache();
    navigate('load', true);
    setSession({ page: 'load' });
    setBusy(false);
    message.success('已清除本地数据');
  }

  return (
    <GlobalContext.Provider value={{
      page, parsedData: current!, saved, storageError, isVertical, busy,
      analyze, resume, returnHome, clearData,
    }}>
      {children}
    </GlobalContext.Provider>
  );
};
