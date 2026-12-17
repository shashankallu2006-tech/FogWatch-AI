import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, ArrowRight, Bell, ChevronDown, Clock3, CloudFog, CloudSun, Compass, Eye, Gauge, HelpCircle, Menu, Moon, Navigation, ShieldCheck, Sun, Wind } from 'lucide-react'
import RouteSearch from './components/RouteSearch'
import MapPanel from './components/MapPanel'
import { demoRoutes, demoStats } from './data/demo'
import { fogScore, riskLabel } from './lib/risk'

const nav = [['Overview', Gauge], ['Route planner', Navigation], ['Weather insights', CloudSun], ['Trip history', Clock3]]

function Sidebar({ dark, setDark, open, onNavigate }) {
  const [active, setActive] = useState('Overview')
  return <aside className={`sidebar ${open ? 'mobile-open' : ''}`}><a className="brand" href="#"><span className="brand-icon"><CloudFog size={20} /></span><span>fog<span>watch</span></span></a><span className="side-caption">WORKSPACE</span><nav aria-label="Main navigation">{nav.map(([name, Icon]) => <button key={name} className={`nav-item ${active === name ? 'active' : ''}`} aria-current={active === name ? 'page' : undefined} onClick={() => { setActive(name); onNavigate?.() }}><Icon size={18} />{name}{name === 'Route planner' && <span className="new-pill">LIVE</span>}</button>)}</nav><div className="sidebar-bottom"><div className="side-weather"><div className="weather-symbol"><Sun size={19} /></div><div><b>Weather aware</b><small>Route conditions</small></div><span className="weather-live" /></div><button className="nav-item" onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}{dark ? 'Light mode' : 'Dark mode'}</button><button className="nav-item"><HelpCircle size={18} />Help & support</button><div className="profile"><div className="avatar">FW</div><div><b>FogWatch driver</b><small>Safety dashboard</small></div><ChevronDown size={16} /></div></div></aside>
}

function Metric({ icon: Icon, label, value, detail, tint, loading }) {
  return <motion.div className="metric-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }} aria-busy={loading}><div className={`metric-icon ${tint}`}><Icon size={19} /></div><div className="metric-copy"><span>{label}</span><strong>{loading ? <span className="metric-skeleton skeleton" aria-label="Updating" /> : value}</strong><small>{loading ? <span className="detail-skeleton skeleton" /> : detail}</small></div></motion.div>
}

function RouteCard({ route, selected, onClick }) {
  return <button className={`route-card ${selected ? 'route-selected' : ''}`} onClick={onClick} aria-pressed={selected}><span className="route-color" style={{ background: route.color }} /><span className="route-info"><b>{route.name}</b><small>{route.distance} <i>·</i> {route.duration}</small></span><span className="route-vis"><b>{route.average} km</b><small>avg visibility</small></span><span className={`score-chip ${route.safe >= 85 ? 'score-good' : 'score-caution'}`}>{route.safe}<small>SAFE</small></span></button>
}

function fromApi(data) {
  const fastest = data.fastestRoute
  const lower = data.lowerExposureRoute
  const unique = [fastest, lower].filter((route, index, all) => route && all.findIndex(item => item.id === route.id) === index)
  return unique.map((route, index) => {
    const samples = route.samples || []
    const visibility = samples.map(point => point.visibilityM).filter(Number.isFinite)
    const average = visibility.length ? visibility.reduce((sum, value) => sum + value, 0) / visibility.length / 1000 : 0
    const fogCount = visibility.filter(value => value < 1000).length
    const isFastest = route.id === fastest.id
    return { id: route.id, name: isFastest ? 'Fastest route' : 'Lower fog exposure', color: isFastest ? '#3988f7' : '#25a47a', distance: `${route.distanceKm} km`, duration: `${Math.floor(route.durationMinutes / 60)}h ${route.durationMinutes % 60}m`, durationMinutes: route.durationMinutes, safe: Math.max(0, 100 - (route.averageRiskScore ?? 0)), average: average.toFixed(1), worst: route.worstVisibilityM == null ? '—' : (route.worstVisibilityM / 1000).toFixed(1), exposure: samples.length ? Math.round(fogCount / samples.length * 100) : 0, points: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]), samples: samples.map(point => ({ place: `${point.distanceKm} km along route`, lat: point.latitude, lng: point.longitude, vis: point.visibilityM == null ? null : point.visibilityM / 1000, humidity: point.humidityPercent, temp: point.temperatureC, wind: point.windSpeedKmh, time: point.time })) }
  })
}

export default function App() {
  const [dark, setDark] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [from, setFrom] = useState('Hyderabad')
  const [to, setTo] = useState('Warangal')
  const [selected, setSelected] = useState('safe')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [demo, setDemo] = useState(true)
  const [result, setResult] = useState(null)
  const [routes, setRoutes] = useState(demoRoutes)
  const safest = routes.find(route => route.id === (result?.lowerExposureRoute.id || 'safe')) || routes.at(-1)
  const fastest = routes.find(route => route.id === (result?.fastestRoute.id || 'fastest')) || routes[0]
  const current = routes.find(route => route.id === selected) || safest
  const samples = current?.samples || []
  const averageRisk = useMemo(() => {
    const valid = samples.filter(point => Number.isFinite(point.vis))
    if (!valid.length) return fogScore({ visibility: 8.2, humidity: 64, wind: 9, temperature: 25 })
    return Math.round(valid.reduce((total, point) => total + fogScore({ visibility: point.vis, humidity: point.humidity ?? 64, wind: point.wind ?? 9, temperature: point.temp ?? 25 }), 0) / valid.length)
  }, [samples])
  const comparable = !!result && (result.recommendation.title.toLowerCase().includes('similar') || result.recommendation.title.toLowerCase().includes('no clear'))
  const placeFrom = result?.origin?.name || demoStats.from
  const placeTo = result?.destination?.name || demoStats.to
  const visibilityNow = samples.find(point => Number.isFinite(point.vis))?.vis
  const weatherVisibility = visibilityNow == null ? demoStats.currentVisibility : `${visibilityNow.toFixed(1)} km`

  async function compare() {
    setLoading(true); setError('')
    try {
      const response = await fetch('/api/compare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin: from, destination: to }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not compare routes. Please try again.')
      const liveRoutes = fromApi(data)
      if (!liveRoutes.length) throw new Error('No routes were returned for this trip.')
      setResult(data); setRoutes(liveRoutes); setSelected(data.lowerExposureRoute.id); setDemo(false)
    } catch (requestError) {
      setResult(null); setRoutes(demoRoutes); setSelected('safe'); setDemo(true)
      setError(`${requestError.message || 'Weather data is unavailable.'} Showing saved Hyderabad → Warangal demo data.`)
    } finally { setLoading(false) }
  }

  function useLocation() {
    navigator.geolocation?.getCurrentPosition(position => setFrom(`${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}`), () => setError('Could not access your location. Enter a starting place instead.'))
  }

  return <div className={dark ? 'app dark' : 'app'}><Sidebar dark={dark} setDark={setDark} open={menuOpen} onNavigate={() => setMenuOpen(false)} />{menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}<main className="main"><header className="topbar"><button className="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu /></button><div className="crumb">Workspace <span>/</span> <b>Route planner</b></div><div className="top-actions"><span className="live-status"><i />{demo ? 'Demo mode' : 'Weather estimate'}</span><button className="icon-button" aria-label="Notifications"><Bell size={18} /></button><div className="avatar small-avatar">FW</div></div></header><div className="page-wrap">
    <section className="welcome"><div className="welcome-copy"><span className="eyebrow">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase()} <i className="sun-dot">✦</i></span><h1>Drive smarter.<br /><em>Drive safer.</em></h1><p>Compare routes using forecast visibility and weather. See the tradeoffs before you choose the road ahead.</p><div className="welcome-points"><span><ShieldCheck size={15} /> Weather aware</span><span><Activity size={15} /> Route by route</span></div></div><div className="hero-visual" aria-hidden="true"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><div className="hero-sun" /><div className="hero-cloud cloud-a" /><div className="hero-cloud cloud-b" /><div className="hero-road"><span /><span /><span /></div><div className="hero-label"><span className="pulse-dot" /> Forecast outlook <b>Check before you go</b></div></div><div className="fog-layer fog-one" /><div className="fog-layer fog-two" /></section>
    <RouteSearch onCompare={compare} loading={loading} from={from} setFrom={setFrom} to={to} setTo={setTo} onLocation={useLocation} />
    {error && <div className="error-banner" role="alert">{error}</div>}
    {loading && <div className="loading-banner" role="status" aria-live="polite"><span>Comparing route options and checking forecast checkpoints…</span><span className="loading-track" aria-hidden="true"><i /></span></div>}
    <div className="section-title"><div><span className="eyebrow">YOUR JOURNEY AT A GLANCE</span><h2>Route conditions</h2></div><span className="date-button"><Clock3 size={15} />{demo ? 'Saved demo data' : `Updated ${new Date(result.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</span></div>
    <section className="metrics-grid"><Metric loading={loading} icon={Navigation} label="Fastest route" value={fastest.duration} detail={`${fastest.distance} · fastest option`} tint="blue-tint" /><Metric loading={loading} icon={ShieldCheck} label="Lower exposure" value={safest.duration} detail={`${safest.safe}/100 estimated score`} tint="green-tint" /><Metric loading={loading} icon={Eye} label="Sample visibility" value={weatherVisibility} detail={demo ? 'Saved checkpoint observation' : 'Forecast checkpoint'} tint="sky-tint" /><Metric loading={loading} icon={CloudSun} label="Weather updated" value={demo ? demoStats.updated : new Date(result.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} detail={demo ? 'Bundled sample' : 'Forecast checked'} tint="amber-tint" /><Metric loading={loading} icon={CloudFog} label="Fog risk" value={riskLabel(averageRisk)} detail={`${averageRisk}/100 · demo heuristic`} tint="green-tint" /><Metric loading={loading} icon={Clock3} label="Travel time difference" value={`+${Math.max(0, (safest.durationMinutes || 0) - (fastest.durationMinutes || 0))} min`} detail="Lower exposure vs. fastest" tint="violet-tint" /></section>
    <section className="analysis-grid"><div className="panel map-panel"><div className="panel-heading"><div><span className="eyebrow">ROUTE ANALYSIS</span><h2>{result?.origin?.name || placeFrom} <ArrowRight size={19} /> {result?.destination?.name || placeTo}</h2></div><span className="map-options"><Compass size={16} /> Map view</span></div><div className="map-wrap"><MapPanel routes={routes} selected={selected} onSelect={setSelected} origin={result ? [result.origin.latitude, result.origin.longitude] : undefined} dark={dark} /><div className="map-legend"><span><i className="legend-blue" />Fastest</span><span><i className="legend-green" />Lower exposure</span><span><i className="legend-red" />Fog risk</span></div><span className="map-credit">© OpenStreetMap · CARTO</span></div><div className="route-list">{routes.map(route => <RouteCard key={route.id} route={route} selected={selected === route.id} onClick={() => setSelected(route.id)} />)}</div></div>
    <div className="right-column"><div className="panel recommendation"><div className="recommend-top"><span className="rec-icon"><ShieldCheck size={20} /></span><span className="confidence">{comparable ? 'COMPARABLE CONDITIONS' : demo ? 'DEMO INSIGHT' : 'ESTIMATED COMPARISON'}</span></div><span className="eyebrow">SAFETY INSIGHT</span><h3>{comparable ? 'Both routes look similar' : result?.recommendation.title || 'Compare your route options'}</h3><p>{result?.recommendation.detail || (demo ? 'The sample shows visibility differences along the faster route. Compare checkpoint conditions and use your judgment.' : 'Enter an origin and destination to see forecast conditions along each route.')}</p><div className="rec-stats"><div><small>LOWEST VISIBILITY</small><b>{safest.worst} km</b></div><div><small>FOG EXPOSURE</small><b>{safest.exposure}%</b></div><div><small>TIME TRADEOFF</small><b>+{Math.max(0, (safest.durationMinutes || 0) - (fastest.durationMinutes || 0))} min</b></div></div><div className="recommend-footer"><span><i /> {demo ? 'Using saved weather data' : 'Forecast based route estimate'}</span><button onClick={() => setSelected(safest.id)}>View route <ArrowRight size={15} /></button></div></div>
    <div className="panel visibility-panel"><div className="panel-heading compact"><div><span className="eyebrow">WEATHER SNAPSHOT</span><h3>Along your route</h3></div><span className="more-button">···</span></div><div className="visibility-feature"><div className="visibility-glyph"><Eye size={21} /></div><div><small>Checkpoint visibility</small><strong>{weatherVisibility}</strong></div><span className="good-pill">{visibilityNow == null ? 'SAMPLE' : visibilityNow < 1 ? 'LOW' : 'FORECAST'}</span></div><div className="weather-details"><div><Wind size={15} /><span>Wind</span><b>{samples.find(point => point.wind)?.wind ?? 9} km/h</b></div><div><CloudSun size={15} /><span>Humidity</span><b>{samples.find(point => point.humidity)?.humidity ?? 64}%</b></div><div><Sun size={15} /><span>Temperature</span><b>{samples.find(point => point.temp)?.temp ?? 25}°C</b></div></div><div className="weather-note"><span>✦</span>Forecast samples are estimates near the route, not road sensors.</div></div></div></section>
    <section className="panel segments-panel"><div className="panel-heading compact"><div><span className="eyebrow">WEATHER CHECKPOINTS</span><h3>Conditions along the way</h3></div><span className="text-button">{samples.length} sampled points</span></div><div className="segments-table"><div className="table-row table-head"><span>LOCATION</span><span>VISIBILITY</span><span>HUMIDITY</span><span>TEMPERATURE</span><span>FOG RISK</span><span>TIME</span></div>{samples.map((point, index) => <div className="table-row" key={index}><span className="loc-cell"><i className="checkpoint-dot" style={{ background: point.vis != null && point.vis < 1 ? '#e55353' : point.vis != null && point.vis < 5 ? '#e79549' : '#2aa17b' }} /><b>{point.place}</b></span><span><b>{point.vis == null ? 'Unavailable' : `${point.vis.toFixed(1)} km`}</b><span className="risk-bar"><i style={{ width: `${Math.min(100, point.vis == null ? 5 : Math.max(10, 100 - point.vis * 9))}%` }} /></span></span><span>{point.humidity == null ? '—' : `${point.humidity}%`}</span><span>{point.temp == null ? '—' : `${point.temp}°C`}</span><span><i className={`risk-indicator ${point.vis != null && point.vis < 5 ? 'moderate' : ''}`} />{point.vis == null ? 'Unknown' : point.vis < 1 ? 'High' : point.vis < 5 ? 'Moderate' : 'Low'}</span><span className="muted">{point.time || '—'}</span></div>)}</div><div className="demo-footer"><span><i />{demo ? 'DEMO MODE' : 'FORECAST MODE'} <b>{demo ? 'Using saved Hyderabad → Warangal weather data' : 'Weather estimates from Open-Meteo via FogWatch API'}</b></span><span>Use local advisories and road signs.</span></div></section>
    <footer><span>FogWatch <i>·</i> Drive smarter. Drive safer.</span><span>Forecast estimates are not guarantees of road safety.</span></footer>
  </div></main></div>
}
