// Catches an error thrown while rendering or drawing a page, so that one broken view shows a message
// in place of a blank site.

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FeedbackLink } from './Feedback';
import { isChunkLoadError } from './staleBuild';

interface Props {
  /** The error is cleared when this changes (e.g. the route), so that other pages stay reachable. */
  resetKey?: unknown;
  children: ReactNode;
}

interface State {
  error: Error | null;
  /** The resetKey the error was caught under. */
  key: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="card" role="alert" style={{ maxWidth: 640, margin: '24px auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Something went wrong on this page</h2>
        {isChunkLoadError(error) && (
          <p style={{ margin: 0 }}>
            The page couldn't be loaded. This usually means the site was updated after you opened it, or the connection dropped.
            Reloading should fix it.
          </p>
        )}
        <p className="small secondary" style={{ margin: 0 }}>{error.message}</p>
        <p style={{ margin: 0 }}>
          <a href={window.location.href} onClick={(e) => { e.preventDefault(); window.location.reload(); }}>Reload the page</a>
          {' · '}
          <FeedbackLink kind="problem">Report this problem</FeedbackLink>
        </p>
      </div>
    );
  }
}
