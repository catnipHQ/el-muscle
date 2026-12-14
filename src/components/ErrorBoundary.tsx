import { Component, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }
  static getDerivedStateFromError(error: Error): State {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error('[El Muscle]', error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-danger/12 text-danger">
          <AlertTriangle className="size-7" />
        </div>
        <h1 className="font-display text-2xl font-bold uppercase">Algo deu errado</h1>
        <p className="max-w-sm text-sm text-muted">
          Seus dados continuam salvos neste dispositivo. Recarregue o aplicativo para continuar. Se o erro persistir, exporte um backup em Perfil.
        </p>
        <pre className="max-w-md overflow-auto rounded-xl bg-surface-2 p-3 text-left text-xs text-subtle">{this.state.error.message}</pre>
        <button type="button" onClick={() => location.reload()} className="h-12 rounded-2xl bg-accent px-6 font-semibold text-on-accent">
          Recarregar
        </button>
      </div>
    )
  }
}
