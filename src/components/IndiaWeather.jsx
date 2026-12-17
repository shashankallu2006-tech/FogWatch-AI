import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { RefreshCw } from 'lucide-react'
import { requestIndiaWeather } from '../lib/api'
import { riskColor } from '../lib/risk'

const indiaBounds = [[6.4, 68.0], [37.2, 97.5]]
const fmt = (n, unit = '') => Number.isFinite(n) ? `${n}${unit}` : '—'
function FitIndia() { const map = useMap(); useEffect(() => { map.fitBounds(indiaBounds, { padding: [8, 8] }) }, [map]); return null }

export default function IndiaWeather({ dark }) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setReport(await requestIndiaWeather()) } catch (e) { setError(e.message || 'Could not load India forecasts.') } finally { setLoading(false) }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  const points = report?.districts || []
  const stats = useMemo(() => {
    const vals = points.map(p => p.visibilityM).filter(Number.isFinite)
    return { avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length / 1000 : null, alerts: points.filter(p => (p.risk?.score || 0) >= 51).length }
  }, [points])
  return <section className="panel state-weather-panel">
    <div className="panel-heading state-weather-heading"><div><span className="eyebrow">INDIA · LIVE FORECAST</span><h2>National weather overview</h2><p>Live forecast snapshots across all 28 states and 8 union territories</p></div><button className="state-refresh" onClick={refresh} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''}/>{loading ? 'Updating' : 'Refresh'}</button></div>
    <div className="state-summary"><span><b>{points.length || '—'}</b> locations</span><span><b>{fmt(stats.avg, ' km')}</b> average visibility</span><span><b>{points.length ? stats.alerts : '—'}</b> elevated-risk locations</span><span className="state-updated">{report?.generatedAt ? `Updated ${new Date(report.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Forecast unavailable'}</span></div>
    {error && <p className="state-error">{error} <button onClick={refresh}>Try again</button></p>}
    <div className="state-map-wrap"><MapContainer center={[22.5, 82.5]} zoom={4} scrollWheelZoom className="state-map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"/><FitIndia/>{points.map(p => <CircleMarker key={p.state} center={[p.latitude,p.longitude]} radius={7} pathOptions={{color:'#fff',weight:2,fillColor:riskColor(Number.isFinite(p.visibilityM)?p.visibilityM/1000:null),fillOpacity:.95}}><Popup><strong>{p.state}</strong> · {p.location}<br/>Visibility {fmt(p.visibilityM,' m')} · Fog estimate {fmt(p.risk?.score,'/100')} ({p.risk?.riskLevel || 'Unknown'})<br/>Temperature {fmt(p.temperatureC,'°C')} · Humidity {fmt(p.humidityPercent,'%')}<br/>Wind {fmt(p.windSpeedKmh,' km/h')} · {p.time ? new Date(p.time).toLocaleString() : ''}</Popup></CircleMarker>)}</MapContainer><span className="map-credit">Forecast points · OpenStreetMap</span></div>
    <div className="district-weather-grid">{points.map(p => <article className="district-weather-card" key={p.state}><div><b>{p.state}</b><span className={`district-risk risk-${(p.risk?.riskLevel || 'unknown').toLowerCase()}`}>{p.risk?.riskLevel || 'Unknown'}</span></div><strong>{p.location} · {fmt(p.visibilityM,' m')}</strong><small>{fmt(p.temperatureC,'°C')} · {fmt(p.humidityPercent,'% humidity')} · {fmt(p.windSpeedKmh,' km/h wind')}</small></article>)}</div>
    <p className="state-disclaimer">These are forecast grid estimates near state and union territory capitals, not observations for every district or village. Fog scores are informational estimates, not official safety advice.</p>
  </section>
}
