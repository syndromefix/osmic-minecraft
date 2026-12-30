import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { SettingsProvider } from './lib/settings';
import { AccountsProvider } from './lib/accounts';
import { ToastProvider } from './lib/toast';
import { UpdaterProvider } from './lib/updater';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SettingsProvider>
      <ToastProvider>
        <UpdaterProvider>
          <AccountsProvider>
            <App />
          </AccountsProvider>
        </UpdaterProvider>
      </ToastProvider>
    </SettingsProvider>
  </React.StrictMode>,
);
