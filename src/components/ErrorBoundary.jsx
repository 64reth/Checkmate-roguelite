import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message ?? 'Unknown error',
    };
  }

  componentDidCatch(error, info) {
    console.error('[CHAINBREAK ERROR]', error, info);
  }

  reset = () => {
    window.localStorage.removeItem('checkmate-roguelite-run');
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="error-screen">
        <section className="error-panel">
          <h1>Chainbreak crashed</h1>
          <p>{this.state.errorMessage}</p>
          <button type="button" onClick={this.reset}>Reset Run</button>
        </section>
      </main>
    );
  }
}
