import React from 'react';
import { createRoot } from 'react-dom/client';
import '../css/theme.css';
import '../css/start.css';
import '../css/auth.css';
import AuthPage from './pages/auth/AuthPage.jsx';
import { installDoubleTapFullscreen } from './utils/doubleTapFullscreen.js';

installDoubleTapFullscreen();
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthPage />
  </React.StrictMode>
);
