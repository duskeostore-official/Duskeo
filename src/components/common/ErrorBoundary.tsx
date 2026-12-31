import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-boundary-view">
          <div>
            <span className="page-kicker">DUSKEO</span>
            <h1>Something went wrong</h1>
            <p className="page-intro">
              We hit an unexpected issue while loading this page. Refreshing usually fixes it.
            </p>
            <div className="error-boundary-actions">
              <button type="button" className="outline" onClick={() => window.location.reload()}>
                RELOAD PAGE
              </button>
              <a className="outline" href="#top" onClick={() => this.setState({ hasError: false, message: '' })}>
                BACK TO HOME
              </a>
            </div>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}
