import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CloudFog } from 'lucide-react'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import RouteSearch from './components/RouteSearch'
import MapPanel from './components/MapPanel'
import DashboardCards from './components/DashboardCards'
import ComparisonPanel from './components/ComparisonPanel'
import RecommendationPanel from './components/RecommendationPanel'
import WeatherCards from './components/WeatherCards'
import WeatherTimeline from './components/WeatherTimeline'
import LoadingState from './components/LoadingState'
import ErrorState from './components/ErrorState'
import Footer from './components/Footer'
import TelanganaWeather from './components/TelanganaWeather'
import IndiaWeather from './components/IndiaWeather'
import { useFogWatch } from './hooks/useFogWatch'
import { formatComparison } from './lib/formatComparison'
import './styles/app-components.css'

export default function App() {
  const { mode, origin, setOrigin, destination, setDestination, comparison, loading, error, setError, compare, loadDemo } = useFogWatch()
  const [dark, setDark] = useState(false)
  const [selectedId, setSelectedId] = useState('demo-lower-risk')
  const [menuOpen, setMenuOpen] = useState(false)
  const [currentLocation, setCurrentLocation] = useState(null)
  const routes = useMemo(() => formatComparison(comparison), [comparison])
  const fastest = routes.find(route => route.id === comparison.fastestRoute?.id || route.isFastest) || routes[0]
  const safest = routes.find(route => route.id === (comparison.safestRoute || comparison.lowerExposureRoute)?.id || route.isSafest) || routes.at(-1)
  const selected = routes.find(route => route.id === selectedId) || routes.find(route => route.id === comparison.recommendation?.routeId) || safest
  const originPoint = comparison.origin ? [comparison.origin.latitude, comparison.origin.longitude] : null

  useEffect(() => {
    const target = comparison.recommendation?.routeId || comparison.safestRoute?.id || comparison.lowerExposureRoute?.id || routes[0]?.id
    if (target) setSelectedId(target)
  }, [comparison])

  async function changeMode(nextMode) {
    if (nextMode === 'demo') { setCurrentLocation(null); await loadDemo(); return }
    await compare(origin, destination)
  }

  function locate() {
    if (!navigator.geolocation) { setError({ message: 'Location access is not available in this browser. Enter a starting place instead.' }); return }
    navigator.geolocation.getCurrentPosition(position => {
      const lat = Number(position.coords.latitude.toFixed(5))
      const lng = Number(position.coords.longitude.toFixed(5))
      setCurrentLocation([lat, lng])
      setOrigin(`${lat}, ${lng}`)
      setError(null)
    }, () => setError({ message: 'Could not access your location. Check browser location permission or enter a starting place.' }))
  }

  return <div className={dark ? 'app dark' : 'app'}><Navbar mode={mode} dark={dark} onTheme={() => setDark(value => !value)} onMode={changeMode} loading={loading} onMenu={() => setMenuOpen(true)} />
    {menuOpen && <><button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} /><aside className="mobile-drawer"><div className="drawer-brand"><CloudFog size={20} /> fogwatch</div><button onClick={() => { setMenuOpen(false); changeMode('live') }}>Live route analysis</button><button onClick={() => { setMenuOpen(false); changeMode('demo') }}>Saved demo</button><button onClick={() => setDark(value => !value)}>{dark ? 'Light theme' : 'Dark theme'}</button></aside></>}
    <main className="main"><div className="page-wrap"><Hero mode={mode} /><RouteSearch onCompare={(nextOrigin, nextDestination) => compare(nextOrigin, nextDestination)} loading={loading} from={origin} setFrom={value => { setCurrentLocation(null); setOrigin(value) }} to={destination} setTo={setDestination} onLocation={locate} /><ErrorState error={error} onRetry={() => compare(origin, destination)} />{loading && <LoadingState />}
      <div className="section-title"><div><span className="eyebrow">YOUR JOURNEY AT A GLANCE</span><h2>{comparison.origin?.name || `${origin} → ${destination}`}</h2></div><span className={`mode-stamp ${mode}`}><i />{mode === 'demo' ? 'DEMO MODE · SAVED WEATHER' : `LIVE FORECAST · ${comparison.generatedAt ? new Date(comparison.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Updated'}`}</span></div>
      <DashboardCards fastest={fastest} safest={safest} selected={selected} mode={mode} updatedAt={comparison.generatedAt} loading={loading} />
      <IndiaWeather dark={dark} />
      <TelanganaWeather dark={dark} />
      <section className="analysis-grid"><div className="panel map-panel"><div className="panel-heading"><div><span className="eyebrow">LIVE ROUTE ANALYSIS</span><h2>{comparison.origin?.name || origin} <ArrowRight size={18} /> {comparison.destination?.name || destination}</h2></div><span className="map-options">Interactive map · {routes.length} routes</span></div><div className="map-wrap"><MapPanel routes={routes} selected={selected?.id} onSelect={setSelectedId} origin={originPoint} currentLocation={currentLocation} dark={dark} /><div className="map-legend"><span><i className="legend-blue" />Fastest</span><span><i className="legend-green" />Lowest risk</span><span><i className="legend-risk" />Fog risk</span></div><span className="map-credit">© OpenStreetMap · CARTO</span></div><ComparisonPanel routes={routes} fastest={fastest} safest={safest} selectedId={selected?.id} onSelect={setSelectedId} /></div><div className="right-column"><RecommendationPanel recommendation={comparison.recommendation} route={safest} mode={mode} /><WeatherTimeline samples={selected?.samples || []} /></div></section>
      <WeatherCards samples={selected?.samples || []} />
      <Footer mode={mode} />
    </div></main>
  </div>
}
