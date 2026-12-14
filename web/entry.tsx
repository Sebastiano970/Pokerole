// Punto di partenza del sito: la stessa app di src/, disegnata nel browser
import { createRoot } from 'react-dom/client';
import App from '../src/App';
import { installDragScroll } from './dragscroll';
installDragScroll();
createRoot(document.getElementById('root')!).render(<App />);
