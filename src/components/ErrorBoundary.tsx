import { Component, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0e1525] p-6 text-center text-[#f5efe4]">
          <h1 className="font-display text-2xl font-bold text-[#fde68a]">Terjadi Gangguan</h1>
          <p className="mt-2 max-w-md text-sm text-[#cbd5e1]">
            Aplikasi mengalami kendala tak terduga. Silakan muat ulang halaman untuk melanjutkan.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 cursor-pointer rounded-lg bg-[#f5c451] px-5 py-2.5 text-sm font-bold text-[#141a24] hover:bg-[#fde073]"
          >
            Muat Ulang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
