import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient } from '../../engine/net/ApiClient.js';

const AppContext = createContext(null);

const SETTINGS_KEY = 'tk_v2_settings';

function loadLocalSettings() {
  try {
    return {
      sensitivity: 1.0,
      fov: 75,
      touchMode: 'auto', // 'auto' | 'always' | 'off'
      touchOpacity: 0.85,
      touchScale: 1.0,
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'),
    };
  } catch {
    return { sensitivity: 1.0, fov: 75, touchMode: 'auto', touchOpacity: 0.85, touchScale: 1.0 };
  }
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadout, setLoadout] = useState({
    charId: 'devgru_blue',
    primaryWeapon: 'ak47',
    mode: 'tdm',
    mapId: 'warehouse',
    weather: 'day',
    difficulty: 'normal',
  });
  const [settings, setSettingsState] = useState(loadLocalSettings);
  const [activeBattleRoom, setActiveBattleRoom] = useState(null);

  useEffect(() => {
    apiClient.bootstrapSession().then((u) => {
      if (u) {
        setUser(u);
        setLoadout((prev) => ({
          ...prev,
          charId: u.selectedChar || prev.charId,
          primaryWeapon: u.selectedWeapon || prev.primaryWeapon,
        }));
      }
      setAuthReady(true);
    });
  }, []);

  const updateSettings = (patch) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const updateLoadout = (patch) => {
    setLoadout((prev) => {
      const next = { ...prev, ...patch };
      if (user && !user.isGuest && (patch.charId || patch.primaryWeapon)) {
        apiClient.saveLoadout(next.charId, next.primaryWeapon);
      }
      return next;
    });
  };

  const logout = async () => {
    await apiClient.logout();
    setUser(null);
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        authReady,
        logout,
        loadout,
        updateLoadout,
        settings,
        updateSettings,
        activeBattleRoom,
        setActiveBattleRoom,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
