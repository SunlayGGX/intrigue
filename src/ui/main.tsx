import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/instrument-sans/wght-italic.css';
import '@fontsource-variable/literata/index.css';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/fraunces/index.css';
import '@fontsource-variable/lexend/index.css';
import '@fontsource-variable/caveat/index.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/400-italic.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/400-italic.css';
import '@fontsource/courier-prime/700.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { onWord } from './Words.tsx';
import { start } from './store.ts';

window.addEventListener('dragover', (e) => e.preventDefault()); // a file dropped beside a target must not replace the app
window.addEventListener('drop', (e) => e.preventDefault());
void start({ word: onWord }).then(() => createRoot(document.getElementById('root')!).render(<App />));
