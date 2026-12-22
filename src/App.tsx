import { useGameStore } from './store/gameStore';
import { LoadingPage } from './pages/LoadingPage';
import { HomePage } from './pages/HomePage';
import { HowToPlayPage } from './pages/HowToPlayPage';
import { LevelSelectPage } from './pages/LevelSelectPage';
import { GamePage } from './pages/GamePage';
import { ResultsPage } from './pages/ResultsPage';
import { DecisionReplayPage } from './pages/DecisionReplayPage';
import { SettingsPage } from './pages/SettingsPage';
import { CreditsPage } from './pages/CreditsPage';

export default function App() {
  const screen = useGameStore((s) => s.screen);

  switch (screen) {
    case 'loading':
      return <LoadingPage />;
    case 'menu':
      return <HomePage />;
    case 'how_to_play':
      return <HowToPlayPage />;
    case 'level_select':
      return <LevelSelectPage />;
    case 'game':
      return <GamePage />;
    case 'results':
      return <ResultsPage />;
    case 'replay':
      return <DecisionReplayPage />;
    case 'settings':
      return <SettingsPage />;
    case 'credits':
      return <CreditsPage />;
    default:
      return <HomePage />;
  }
}
