import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.ready.then(() => setTimeout(() => {
    for (const p of ['', '/leaderboard', '/chat']) fetch(`/api/matches/demo${p}`).catch(() => {});
  }, 1000));
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
