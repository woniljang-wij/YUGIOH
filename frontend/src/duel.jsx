import { createRoot } from 'react-dom/client';
import '../css/theme.css';
import '../css/card-frame.css';
import '../css/duel.css';
import DuelPage from './pages/duel/DuelPage.jsx';
import { installDoubleTapFullscreen } from './utils/doubleTapFullscreen.js';

installDoubleTapFullscreen();
createRoot(document.getElementById('root')).render(<DuelPage />);
