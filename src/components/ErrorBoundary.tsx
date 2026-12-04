import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void; label?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void; label?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan saat merender tampilan.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-2xl border border-[var(--nx-danger)]/40 bg-[var(--nx-danger-bg)] text-center space-y-3 my-4">
          <div className="w-10 h-10 mx-auto rounded-xl bg-[var(--nx-danger)]/15 text-[var(--nx-danger)] flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm font-bold text-[var(--nx-text)]">
            {this.props.label || 'Tampilan mengalami gangguan sementara'}
          </div>
          <div className="text-xs text-[var(--nx-muted)] max-w-md mx-auto">
            {this.state.message}
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset?.();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Muat Ulang Tampilan
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
