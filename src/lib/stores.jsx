import { createContext, useContext, useEffect, useState, useRef } from 'react';
import { platformsCol, storesCol, onSnapshot, upsertPlatform, upsertStore, migratePerStoreAssigns } from './firestore';
import { DEFAULT_PLATFORMS, DEFAULT_STORES } from './config';

const StoresContext = createContext({
  platforms: [],
  stores: [],
  loading: true,
  getStoresForPlatform: () => [],
  getStore: () => null,
  getPlatform: () => null,
  resolveAppliesTo: () => [],
});

export function StoresProvider({ children }) {
  const [platforms, setPlatforms] = useState([]);
  const [stores, setStores] = useState([]);
  const [loadingP, setLoadingP] = useState(true);
  const [loadingS, setLoadingS] = useState(true);
  const [seededP, setSeededP] = useState(false);
  const [seededS, setSeededS] = useState(false);

  // Subscribe + seed platforms
  // V29 BUG #5 fix: Always update list state — seed only triggers when list is empty
  // and seed hasn't run this session. Removed early return on seed so list state
  // stays in sync if user deletes everything mid-session.
  useEffect(() => {
    const unsub = onSnapshot(platformsCol(), async (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));

      if (list.length === 0 && !seededP) {
        setSeededP(true);
        try {
          await Promise.all(DEFAULT_PLATFORMS.map(p => upsertPlatform(p)));
        } catch (e) { console.error('Seed platforms failed:', e); }
        // Don't return early — let next snapshot update list state
      }

      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      setPlatforms(list);
      setLoadingP(false);
    });
    return unsub;
  }, [seededP]);

  // Subscribe + seed stores
  useEffect(() => {
    const unsub = onSnapshot(storesCol(), async (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));

      if (list.length === 0 && !seededS && platforms.length > 0) {
        setSeededS(true);
        try {
          await Promise.all(DEFAULT_STORES.map(s => upsertStore(s)));
        } catch (e) { console.error('Seed stores failed:', e); }
        // Don't return early — let next snapshot update list state
      }

      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      setStores(list);
      setLoadingS(false);
    });
    return unsub;
  }, [seededS, platforms.length]);

  const getStoresForPlatform = (platformId) =>
    stores.filter(s => s.platformId === platformId);

  const getStore = (storeId) => stores.find(s => s.id === storeId) || null;

  const getPlatform = (platformId) => platforms.find(p => p.id === platformId) || null;

  // Resolve appliesTo for a task → returns array of active stores
  // appliesTo: undefined | 'all' | string[] (storeIds) | platformId-prefixed (e.g. ['shopee'])
  const resolveAppliesTo = (appliesTo) => {
    const activeStores = stores.filter(s => s.active !== false);
    if (!appliesTo || appliesTo === 'all') return activeStores;
    if (!Array.isArray(appliesTo)) return activeStores;

    return activeStores.filter(s => {
      // Match by store id
      if (appliesTo.includes(s.id)) return true;
      // Match by platform id prefix (e.g. 'shopee' matches all shopee stores)
      if (appliesTo.includes(`platform:${s.platformId}`)) return true;
      return false;
    });
  };

  // V30: Run per-store assigns migration once after stores+platforms load.
  // Uses a ref to ensure idempotency in same browser tab; the firestore-side
  // metaDoc flag handles cross-tab idempotency.
  const migrationRanRef = useRef(false);
  const ready = !loadingP && !loadingS && stores.length > 0;
  useEffect(() => {
    if (!ready) return;
    if (migrationRanRef.current) return;
    migrationRanRef.current = true;
    // Build a closure-bound resolver capturing current stores
    const currentStores = stores;
    const resolver = (appliesTo) => {
      const activeStores = currentStores.filter(s => s.active !== false);
      if (!appliesTo || appliesTo === 'all') return activeStores;
      if (!Array.isArray(appliesTo)) return activeStores;
      return activeStores.filter(s => {
        if (appliesTo.includes(s.id)) return true;
        if (appliesTo.includes(`platform:${s.platformId}`)) return true;
        return false;
      });
    };
    migratePerStoreAssigns(resolver).catch(e => console.error('Migrate v30 failed:', e));
  }, [ready, stores]);

  return (
    <StoresContext.Provider value={{
      platforms,
      stores,
      loading: loadingP || loadingS,
      getStoresForPlatform,
      getStore,
      getPlatform,
      resolveAppliesTo,
    }}>
      {children}
    </StoresContext.Provider>
  );
}

export function useStores() {
  return useContext(StoresContext);
}
