import React, { Component, ErrorInfo, ReactNode } from 'react'

interface Props {
    children: ReactNode
}

interface State {
    hasError: boolean
    error: Error | null
    errorInfo: ErrorInfo | null
}

class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props)
        this.state = {
            hasError: false,
            error: null,
            errorInfo: null
        }
    }

    static getDerivedStateFromError(error: Error): State {
        return {
            hasError: true,
            error,
            errorInfo: null
        }
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('ErrorBoundary caught an error:', error, errorInfo)
        this.setState({
            error,
            errorInfo
        })
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="flex flex-col items-center justify-center h-screen w-screen bg-gradient-to-br from-red-900/80 to-red-600/80 backdrop-blur-sm overflow-hidden p-6">
                    <div className="bg-black/60 backdrop-blur-md rounded-2xl p-6 border-2 border-red-500 shadow-2xl max-w-2xl">
                        <div className="text-red-400 text-4xl mb-4 text-center">Error</div>
                        <h2 className="text-white text-xl font-bold mb-3 text-center">
                            Something went wrong
                        </h2>
                        <div className="bg-black/40 rounded-lg p-4 mb-4">
                            <p className="text-red-300 text-sm font-mono">
                                {this.state.error?.toString()}
                            </p>
                        </div>
                        {this.state.errorInfo && (
                            <details className="bg-black/40 rounded-lg p-4 mb-4">
                                <summary className="text-gray-300 text-sm cursor-pointer mb-2">
                                    Stack trace
                                </summary>
                                <pre className="text-gray-400 text-xs font-mono overflow-auto max-h-64">
                                    {this.state.errorInfo.componentStack}
                                </pre>
                            </details>
                        )}
                        <div className="text-xs text-gray-400 text-center">
                            <p>Please check the console for more details</p>
                        </div>
                    </div>
                </div>
            )
        }

        return this.props.children
    }
}

export default ErrorBoundary
