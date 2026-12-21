import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

const formatBoundaryMessage = (raw: string): string => {
  if (!raw) return 'Ocurrió un error inesperado al cargar la aplicación.';
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
    if (parsed.error && /permission|insufficient/i.test(parsed.error)) {
      return 'No tienes permisos para realizar esta acción en la nube. Verifica que hayas iniciado sesión con tu cuenta de Google verificada.';
    }
    if (parsed.error) return parsed.error;
  } catch {
    // Plain error message
  }
  return raw;
};

export class FirebaseErrorBoundary extends React.Component<Props, State> {
  props: Props;
  state: State;

  constructor(props: Props) {
    super(props);
    this.props = props;
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatBoundaryMessage(error.message),
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-center">
            <h1 className="text-lg font-bold">Error de sesión o sincronización</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 text-white hover:bg-guardian-700 cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
