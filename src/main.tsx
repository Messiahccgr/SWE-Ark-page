import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { readLang, readRoute } from './navigation';
import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4/standard.css';
import '@fontsource-variable/source-serif-4/standard-italic.css';
import '@fontsource-variable/noto-sans-sc';
import './style.css';
import './navigation.css';
import './project/project.css';

const root = document.getElementById('root')!;
const app = <React.StrictMode><App /></React.StrictMode>;

// Static hosting ships the English project as HTML. Deep links and saved
// preferences can intentionally request a different page on first render.
if (root.hasChildNodes() && readRoute().product === 'project' && readLang() === 'en' && document.documentElement.dataset.theme !== 'dark') {
  ReactDOM.hydrateRoot(root, app);
} else {
  ReactDOM.createRoot(root).render(app);
}
