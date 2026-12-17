import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { LobbyPage } from './pages/LobbyPage.jsx';
import { ArmoryPage } from './pages/ArmoryPage.jsx';
import { RoomsPage } from './pages/RoomsPage.jsx';
import { RoomLobbyPage } from './pages/RoomLobbyPage.jsx';
import { LeaderboardPage } from './pages/LeaderboardPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { PlayPage } from './pages/PlayPage.jsx';

function ProtectedShell({ children }) {
  const { user, authReady } = useApp();
  if (!authReady) return <div style={{ padding: 40, textAlign: 'center' }}>Đang khôi phục phiên đăng nhập...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="spa-shell">
      <Navbar />
      <main className="spa-main">{children}</main>
    </div>
  );
}

function ProtectedPlay() {
  const { user, authReady } = useApp();
  if (!authReady) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <PlayPage />;
}

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/lobby" element={<ProtectedShell><LobbyPage /></ProtectedShell>} />
          <Route path="/armory" element={<ProtectedShell><ArmoryPage /></ProtectedShell>} />
          <Route path="/rooms" element={<ProtectedShell><RoomsPage /></ProtectedShell>} />
          <Route path="/room/:code" element={<ProtectedShell><RoomLobbyPage /></ProtectedShell>} />
          <Route path="/leaderboard" element={<ProtectedShell><LeaderboardPage /></ProtectedShell>} />
          <Route path="/settings" element={<ProtectedShell><SettingsPage /></ProtectedShell>} />
          <Route path="/play" element={<ProtectedPlay />} />
          <Route path="*" element={<Navigate to="/lobby" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
