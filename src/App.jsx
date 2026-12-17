import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

function FitRoutes({ routes }) {
  const map = useMap()
  useEffect(() => {
    const coords = routes.flatMap((route) => route.geometry.coordinates.map(([lon, lat]) => [lat, lon]))
    if (coords.length) map.fitBounds(coords, { padding: [28, 28], maxZoom: 10 })
  }, [map, routes])
  return null
}

function RiskPill({ band }) {
  return <span className={`risk-pill risk-${band.toLowerCase().replaceAll(' ', '-')}`}>{band}</span>
}

function RouteCard({ route, label, accent, recommended }) {
  return (
    <article className={`route-card ${recommended ? 'route-recommended' : ''}`}>
      <div className="route-card-top">
        <div className={`option-icon ${accent}`}>{accent === 'fastest' ? '↗' : '◉'}</div>
        <div className="route-card-title"><span className="option-label">{label}</span><strong>{route.durationMinutes}<small> min</small></strong></div>
        <RiskPill band={route.riskBand} />
      </div>
      <div className="route-stats">
        <div><span>Distance</span><strong>{route.distanceKm} km</strong></div>
        <div><span>Avg. fog risk</span><strong>{route.averageRiskScore}/100</strong></div>
        <div><span>Worst visibility</span><strong>{route.worstVisibilityM == null ? 'Unavailable' : `${route.worstVisibilityM} m`}</strong></div>
      </div>
      <p className="route-explanation">{route.explanation}</p>
      <details className="sample-details"><summary>Weather samples ({route.samples.length})</summary>
        <div className="sample-list">{route.samples.map((sample, index) => <div className="sample-row" key={`${sample.latitude}-${sample.longitude}-${index}`}>
          <span>{sample.distanceKm} km along route</span><span>{sample.visibilityM == null ? 'Visibility unavailable' : `${sample.visibilityM} m visibility`}</span><span>{sample.time ?? 'Forecast time unavailable'} UTC</span>
          <span>{sample.humidityPercent == null ? 'Humidity unavailable' : `${sample.humidityPercent}% humidity`} · {sample.temperatureC == null ? 'Temperature unavailable' : `${sample.temperatureC}°C`} · {sample.windSpeedKmh == null ? 'Wind unavailable' : `${sample.windSpeedKmh} km/h wind`}</span>
        </div>)}</div>
      </details>
    </article>
  )
}

function App() {
  const [origin, setOrigin] = useState('Hyderabad')
  const [destination, setDestination] = useState('Warangal')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    setLoading(true)
    try {
      const response = await fetch('/api/compare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin, destination }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not compare routes. Please try again.')
      setResult(data)
    } catch (requestError) {
      setError(requestError.message || 'Could not reach FogWatch. Check that the API server is running.')
    } finally {
      setLoading(false)
    }
  }

  const mapRoutes = useMemo(() => {
    if (!result) return []
    const selected = [result.fastestRoute, result.lowerExposureRoute].filter(Boolean)
    return selected.filter((route, index) => selected.findIndex((candidate) => candidate.id === route.id) === index)
  }, [result])

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="/" aria-label="FogWatch home"><span className="brand-mark" aria-hidden="true"><span /></span><span>fogwatch<span className="brand-ai">.ai</span></span></a><span className="status"><i /> Winter travel safety</span></header>

    <section className="hero">
      <div className="hero-copy"><p className="eyebrow">A clearer way to travel</p><h1>See the fog<br /><em>before the road.</em></h1><p className="intro">Compare route conditions and make a more informed journey decision.</p></div>
      <form className="trip-card" onSubmit={handleSubmit}>
        <div className="card-heading"><div><p className="eyebrow">Plan your journey</p><h2>Where are you headed?</h2></div><span className="route-glyph" aria-hidden="true">↗</span></div>
        <label className="field-label" htmlFor="origin">FROM</label>
        <div className="input-wrap"><span className="pin" aria-hidden="true" /><input id="origin" required maxLength={100} value={origin} onChange={(event) => setOrigin(event.target.value)} placeholder="Starting point" /></div>
        <div className="route-connector" aria-hidden="true" />
        <label className="field-label" htmlFor="destination">TO</label>
        <div className="input-wrap"><span className="pin pin-end" aria-hidden="true" /><input id="destination" required maxLength={100} value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="Destination" /></div>
        <button className="submit-button" type="submit" disabled={loading}>{loading ? 'Checking route conditions…' : 'Compare routes'} <span aria-hidden="true">→</span></button>
        <p className="demo-note"><span aria-hidden="true">✦</span> Live routing and forecast estimates</p>
      </form>
    </section>

    {error && <div className="error-banner" role="alert">{error}</div>}

    <section className="preview" aria-label="Route comparison results">
      <div className="preview-heading"><div><p className="eyebrow">Your route outlook</p><h2>{result ? `${result.origin.name} → ${result.destination.name}` : 'Conditions, at a glance'}</h2></div><span className={`preview-badge ${result ? 'has-result' : ''}`}><span />{result ? 'Live estimate' : 'Ready to compare'}</span></div>
      {result ? <>
        <div className="result-map"><MapContainer center={[17.9, 79.2]} zoom={7} scrollWheelZoom className="leaflet-map">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {mapRoutes.map((route, index) => <GeoJSON key={`${result.generatedAt}-${route.id}`} data={{ type: 'Feature', properties: {}, geometry: route.geometry }} style={{ color: index === 0 ? '#347750' : '#bf8d3e', weight: 5, opacity: 0.88 }} />)}
          <FitRoutes routes={mapRoutes} />
        </MapContainer><div className="map-legend"><span><i className="legend-fast" /> Fastest</span><span><i className="legend-low" /> Lower exposure</span></div></div>
        <div className="recommendation" role="status"><strong>{result.recommendation.title}</strong><span>{result.recommendation.detail}</span></div>
        <div className="route-results"><RouteCard route={result.fastestRoute} label="FASTEST ROUTE" accent="fastest" recommended={result.recommendation.routeId === result.fastestRoute.id} />
          {result.lowerExposureRoute.id !== result.fastestRoute.id && <RouteCard route={result.lowerExposureRoute} label="LOWER ESTIMATED FOG EXPOSURE" accent="visibility" recommended={result.recommendation.routeId === result.lowerExposureRoute.id} />}</div>
        <p className="updated-at">Forecast checked {new Date(result.generatedAt).toLocaleString()} · {result.riskMethod} These are demo thresholds, not official driving-safety standards.</p>
      </> : <div className="empty-state"><div className="empty-mark">↗</div><strong>Enter a trip to compare route conditions</strong><span>We’ll request route options and sample forecast visibility along each one.</span></div>}
    </section>

    <aside className="safety-note"><strong>About these estimates</strong><span>Forecasts are grid-based samples near the route, not road-level sensor readings. FogWatch estimates relative fog exposure and does not guarantee that a route is safe. Always follow local advisories and road signs.</span></aside>
    <footer className="footer"><span>FogWatch helps you understand route conditions.</span><span>Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · Routing via OSRM</span></footer>
  </main>
}

export default App
