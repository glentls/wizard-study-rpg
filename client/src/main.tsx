import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GameProvider } from './game/store';
import { installPixelTheme } from './pixel/theme';
import './styles.css';
import './pixel/pixel.css';

installPixelTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProvider>
      <App />
    </GameProvider>
  </StrictMode>,
);
