import React from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './ErrorBoundary';
import { App2 } from '../ui2/App2';
import { ConfirmProvider } from '../ui2/Confirm';
import { applyTextSize, readTextSize } from '../ui2/textSize';

document.documentElement.dataset.ui = 'v2';
// Before the first paint, so a larger text size doesn't flash in at normal size.
applyTextSize(readTextSize());

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ConfirmProvider>
        <App2 />
      </ConfirmProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
