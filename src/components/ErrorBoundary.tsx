import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="table-surface flex min-h-screen flex-col items-center justify-center px-5 text-center text-[#f4f1ea]">
          <h1 className="font-display text-3xl font-bold text-[#f7f2e8]">
            Wystąpił nieoczekiwany błąd
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#b8b1a6]">
            Nie udało się przetworzyć operacji. Odśwież stronę i spróbuj ponownie.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#c81e2b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#dc2634] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Odśwież stronę
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
