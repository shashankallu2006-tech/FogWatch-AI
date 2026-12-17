import { TriangleAlert } from 'lucide-react'
export default function ErrorState({ error, onRetry }) {
  if (!error) return null
  return <div className="error-banner" role="alert"><TriangleAlert size={17} /><span>{error.message}{error.requestId && <small>Request ID: {error.requestId}</small>}</span>{onRetry && <button onClick={onRetry}>Retry live</button>}</div>
}
