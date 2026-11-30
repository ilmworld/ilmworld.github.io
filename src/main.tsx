import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { Portao, SemFazenda } from './auth/Auth';
import { Fazendas } from './features/Acesso';
import { ConfirmHost } from './ui/kit';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Portao semFazenda={<SemFazenda admin={<Fazendas />} />}>
      <App />
    </Portao>
    <ConfirmHost />
  </StrictMode>,
);

// Funcionamento sem internet (só no app publicado, não no modo de desenvolvimento).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
