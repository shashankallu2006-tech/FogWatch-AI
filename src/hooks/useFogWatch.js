import { useCallback, useEffect, useRef, useState } from 'react'
import demoFallback from '../data/demo.json'
import { requestComparison, requestDemo } from '../lib/api'

export function useFogWatch() {
  const [mode, setMode] = useState('demo')
  const [origin, setOrigin] = useState('Hyderabad')
  const [destination, setDestination] = useState('Warangal')
  const [comparison, setComparison] = useState(demoFallback)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const requestSequence = useRef(0)

  const loadDemo = useCallback(async () => {
    const sequence = ++requestSequence.current
    setLoading(true); setError(null)
    try {
      const saved = await requestDemo()
      if (sequence !== requestSequence.current) return
      setComparison(saved); setOrigin(saved.origin.name.split(',')[0]); setDestination(saved.destination.name.split(',')[0])
    } catch {
      if (sequence === requestSequence.current) setComparison(demoFallback)
    } finally { if (sequence === requestSequence.current) { setMode('demo'); setLoading(false) } }
  }, [])

  const compare = useCallback(async (nextOrigin = origin, nextDestination = destination) => {
    const sequence = ++requestSequence.current
    const requestedOrigin = String(nextOrigin ?? '').trim()
    const requestedDestination = String(nextDestination ?? '').trim()
    setOrigin(requestedOrigin); setDestination(requestedDestination); setError(null)
    if (!requestedOrigin || !requestedDestination || requestedOrigin.length > 100 || requestedDestination.length > 100) {
      setLoading(false)
      setError({ message: !requestedOrigin || !requestedDestination ? 'Enter both a starting point and destination.' : 'Each place must be no longer than 100 characters.' })
      return null
    }
    setLoading(true)
    try {
      const live = await requestComparison(requestedOrigin, requestedDestination)
      if (sequence !== requestSequence.current) return live
      setComparison(live); setMode('live')
      return live
    } catch (requestError) {
      let fallback = demoFallback
      try { fallback = await requestDemo() } catch { /* bundled fixture stays available */ }
      if (sequence !== requestSequence.current) return fallback
      setComparison(fallback); setMode('demo')
      setError({ message: `${requestError.message} Showing saved Hyderabad → Warangal demo data.`, requestId: requestError.requestId })
      return fallback
    } finally { if (sequence === requestSequence.current) setLoading(false) }
  }, [origin, destination])

  useEffect(() => {
    const sequence = ++requestSequence.current
    requestDemo().then(saved => { if (sequence === requestSequence.current) setComparison(saved) }).catch(() => {})
    return () => { requestSequence.current += 1 }
  }, [])
  return { mode, setMode, origin, setOrigin, destination, setDestination, comparison, loading, error, setError, compare, loadDemo }
}
