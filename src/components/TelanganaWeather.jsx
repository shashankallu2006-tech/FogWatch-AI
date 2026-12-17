import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { Cloud, Droplets, Eye, RefreshCw, Thermometer, Wind } from 'lucide-react'
import { requestTelanganaWeather } from '../lib/api'
import { riskColor } from '../lib/risk'

const bounds = [[15.8, 77.0], [19.9, 81.0]]

function FitState() {
  const map = useMap()
  useEffect(() => { map.fitBounds(bounds, { padding: [12, 12] }) }, [map])
  return null
}

const value = (number, suffix = '') => Number.isFinite(number) ? `${number}${suffix}` : '—'

export default function TelanganaWeather({ dark }) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setReport(await requestTelanganaWeather()) }
    catch (requestError) { setError(requestError.message || 'Could not load the live Telangana forecast.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { refresh() }, [refresh])

  const districts = report?.districts || []
  const summary = useMemo(() => {
    const visible = districts.map(point => point.visibilityM).filter(Number.isFinite)
    const highRisk = districts.filter(point => (point.risk?.score ?? 0) >= 51).length
    return { averageVisibility: visible.length ? visible.reduce((sum, current) => sum + current, 0) / visible.length / 1000 : null, highRisk }
  }, [districts])

  return <section className="panel state-weather-panel">
    <div className="panel-heading state-weather-heading"><div><span className="eyebrow">TELANGANA · LIVE FORECAST</span><h2>Statewide weather report</h2><p>Forecast snapshots at all 33 district headquarters</p></div><button className="state-refresh" onClick={refresh} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} />{loading ? 'Updating' : 'Refresh'}</button></div>
    <div className="state-summary"><span><b>{districts.length || '—'}</b> districts</span><span><b>{value(summary.averageVisibility, ' km')}</b> average visibility</span><span><b>{districts.length ? summary.highRisk : '—'}</b> high fog risk</span><span className="state-pipeline">S3 · API Gateway · Lambda · DynamoDB · EventBridge · SNS</span><span className="state-updated">{report?.generatedAt ? `Forecast report ${new Date(report.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Forecast time unavailable'}</span></div>
    {error && <p className="state-error">{error} <button onClick={refresh}>Try again</button></p>}
    {!report && loading && <div className="state-loading">Loading live forecasts for Telangana districts…</div>}
    <div className="state-map-wrap"><MapContainer center={[17.9, 79.1]} zoom={7} scrollWheelZoom className="state-map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · CARTO' url={`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png?key=YOUR_KEY`} /><FitState />{districts.map(point => <CircleMarker key={point.district} center={[point.latitude, point.longitude]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: riskColor(point.visibilityM == null ? null : point.visibilityM / 1000), fillOpacity: .95 }}><Popup><strong>{point.district}</strong><br/>Live forecast · {point.time ? new Date(point.time).toLocaleString() : 'time unavailable'}<br/>Visibility {value(point.visibilityM, ' m')} · Fog score {value(point.risk?.score, '/100')} ({point.risk?.riskLevel || 'Unknown'})<br/>Temperature {value(point.temperatureC, '°C')} · Humidity {value(point.humidityPercent, '%')}<br/>Wind {value(point.windSpeedKmh, ' km/h')} · Cloud cover {value(point.cloudCover, '%')}</Popup></CircleMarker>)}</MapContainer><div className="state-map-legend"><span><i style={{ background: '#35a77a' }} />Lower risk</span><span><i style={{ background: '#e1b73e' }} />Moderate</span><span><i style={{ background: '#df7543' }} />High</span><span><i style={{ background: '#d94454' }} />Very low visibility</span></div></div>
    <div className="district-weather-grid">{districts.map(point => <article className="district-weather-card" key={point.district}><div><b>{point.district}</b><span className={`district-risk risk-${(point.risk?.riskLevel || 'unknown').toLowerCase()}`}>{point.risk?.riskLevel || 'Unknown'}</span></div><strong><Eye size={14}/>{value(point.visibilityM, ' m')}</strong><small><Thermometer size={12}/>{value(point.temperatureC, '°C')} <Droplets size={12}/>{value(point.humidityPercent, '%')} <Wind size={12}/>{value(point.windSpeedKmh, ' km/h')} <Cloud size={12}/>{value(point.cloudCover, '%')}</small></article>)}</div>
    <p className="state-disclaimer">Forecasts are model estimates for district headquarters, not observations across every village or road. Source: Open-Meteo. Fog scores are estimates, not official travel-safety advice.</p>
  </section>
}
