import React from 'react'
import ReactDOM from 'react-dom/client'
import App, { shouldUseDeveloperApp } from './App'
import { prepareRemoteRoomEntry } from './prototype/peripheral/remote-room-entry'

// Scrub legacy credential URLs before mounting the lobby or its image assets.
if (!shouldUseDeveloperApp()) prepareRemoteRoomEntry(import.meta.env.DEV)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)