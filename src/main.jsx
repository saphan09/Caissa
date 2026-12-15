import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/cinzel-decorative/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import 'chessground/assets/chessground.base.css';
import './styles/theme.css';
import './styles/board.css';
import './styles/pieces.css';
import './styles/pieces-svg.css';
import App from './App.jsx';
import { requestPersistentStorage } from './lib/store.js';

requestPersistentStorage();

createRoot(document.getElementById('root')).render(<App />);
