import React from 'react';
import { createRoot } from 'react-dom/client';
import '../css/theme.css';
import '../css/start.css';
import StartPage from './pages/start/StartPage.jsx';
import { installDoubleTapFullscreen } from './utils/doubleTapFullscreen.js';

installDoubleTapFullscreen();
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StartPage />
  </React.StrictMode>
);
