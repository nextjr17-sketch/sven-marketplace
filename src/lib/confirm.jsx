import { createContext, useContext, useState, useCallback } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';

const ConfirmContext = createContext(null);

// Provider wraps app
export function ConfirmProvider({ children }) {
  const [state, setState] = useState({ open: false });

  const confirm = useCallback((opts) => {
    return new Promise((resolve) => {
      setState({
        open: true,
        ...opts,
        onConfirm: () => {
          setState({ open: false });
          resolve(true);
        },
        onCancel: () => {
          setState({ open: false });
          resolve(false);
        },
      });
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={state.open}
        title={state.title}
        message={state.message}
        warning={state.warning}
        confirmText={state.confirmText}
        cancelText={state.cancelText}
        variant={state.variant}
        icon={state.icon}
        onConfirm={state.onConfirm}
        onCancel={state.onCancel}
      />
    </ConfirmContext.Provider>
  );
}

// Hook returns async confirm() function
// Usage:
//   const confirm = useConfirm();
//   const ok = await confirm({ title: 'Delete?', message: 'Sure?', variant: 'danger' });
//   if (!ok) return;
export function useConfirm() {
  const fn = useContext(ConfirmContext);
  if (!fn) {
    // Fallback for safety
    return async (opts) => window.confirm(opts.message || 'Confirm?');
  }
  return fn;
}
