import { Component } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { tr } from '../lib/i18nText.js';

// A crash in one screen shows a friendly message instead of a blank page (EC-46).
// `resetKey` (the current path) clears the error when the user navigates away.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <span className="grid size-16 place-items-center rounded-3xl bg-danger-soft text-danger-ink">
          <TriangleAlert className="size-7" aria-hidden />
        </span>
        <h1 className="mt-6 text-2xl font-extrabold">{tr('Something went wrong on this screen')}</h1>
        <p className="mt-2 text-sm text-muted">
          {tr('Your bookings and payments are safe; nothing was changed. Reloading usually fixes it.')}
        </p>
        <button
          type="button" onClick={() => window.location.reload()}
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
        >
          <RefreshCw className="size-4" aria-hidden /> {tr('Reload the page')}
        </button>
        <p className="mt-6 max-w-full truncate text-xs text-muted">{tr('Details: {{text}}', { text: String(this.state.error?.message ?? this.state.error) })}</p>
        {this.state.error?.requestId && (
          <p className="mt-1 font-mono text-xs text-muted">{tr('Reference: {{id}}', { id: this.state.error.requestId })}</p>
        )}
      </div>
    );
  }
}
