import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Survey from './pages/Survey';
import './index.css';

// A pesquisa é pública e anônima: /responder?c=CODIGO (não passa pelo login).
const isSurvey = window.location.pathname.startsWith('/responder');

createRoot(document.getElementById('root')!).render(<StrictMode>{isSurvey ? <Survey /> : <App />}</StrictMode>);
