import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import DemoBanner from './demo/DemoBanner.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {import.meta.env.VITE_DEMO && <DemoBanner />}
    <App />
  </StrictMode>,
);
