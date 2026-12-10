import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { onAppResume } from './resume';
type Features = {backdatedEntryEnabled:boolean; newDesignEnabled?:boolean};
export function useAppFeatures() {
  const [backdatedEntryEnabled, setEnabled] = useState(false);
  const [newDesignEnabled, setNewDesign] = useState(true);
  const refreshFeatures = useCallback(async () => {
    try { const features = await api.get<Features>('/api/app-features'); setEnabled(features.backdatedEntryEnabled); setNewDesign(features.newDesignEnabled !== false); }
    catch { /* Server checks permission when saving. */ }
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {void refreshFeatures();}, 15000);
    const stop = onAppResume(() => {void refreshFeatures();});
    return () => {clearInterval(timer); stop();};
  }, [refreshFeatures]);
  const setBackdatedEntryEnabled = async (enabled:boolean) => {
    const saved = await api.put<Features>('/api/app-features/backdated-entry', {enabled});
    setEnabled(saved.backdatedEntryEnabled);
  };
  const setNewDesignEnabled = async (enabled:boolean) => {
    const saved = await api.put<Features>('/api/app-features/new-design', {enabled});
    setNewDesign(saved.newDesignEnabled !== false);
  };
  return {backdatedEntryEnabled, refreshFeatures, setBackdatedEntryEnabled, newDesignEnabled, setNewDesignEnabled};
}
