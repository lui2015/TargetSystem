import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { applyTheme, useTheme } from './store/theme';

// 启动时立即应用持久化主题，避免首屏闪烁
applyTheme(useTheme.getState().theme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename="/TargetSystem">
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
