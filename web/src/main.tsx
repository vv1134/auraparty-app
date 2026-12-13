import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

interface BoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected view error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#070a14',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            gap: 12,
          }}
        >
          <div style={{ fontSize: 36 }}>👑</div>
          <strong style={{ fontSize: 18, color: '#fde047' }}>AuraParty View Recovered</strong>
          <div style={{ fontSize: 12, color: '#94a3b8', maxWidth: 280 }}>{this.state.message}</div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
            }}
            className="gold-btn"
            style={{ padding: '10px 20px', fontSize: 13 }}
          >
            Return Safely
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
