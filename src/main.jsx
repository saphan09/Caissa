import { createRoot } from 'react-dom/client';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource-variable/rubik/wght.css';
import 'chessground/assets/chessground.base.css';
import './styles/theme.css';
import './styles/board.css';
import './styles/pieces.css';
import './styles/pieces-svg.css';
import App from './App.jsx';
import { requestPersistentStorage } from './lib/store.js';

requestPersistentStorage();

createRoot(document.getElementById('root')).render(<App />);
