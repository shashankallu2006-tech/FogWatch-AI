import { Cloud, CloudFog, CloudSun, Droplets, Eye, Thermometer, Wind } from 'lucide-react'
import { classifyRisk } from '../lib/risk'
const fields = [
  ['Visibility', 'vis', 'km', Eye], ['Humidity', 'humidity', '%', Droplets], ['Temperature', 'temp', '°C', Thermometer], ['Wind speed', 'wind', 'km/h', Wind], ['Cloud cover', 'cloudCover', '%', Cloud], ['Weather code', 'weatherCode', '', CloudSun],
]
export default function WeatherCards({ samples }) {
  return <section className="panel weather-card-panel"><div className="panel-heading compact"><div><span className="eyebrow">WEATHER CHECKPOINTS</span><h3>Conditions along the route</h3></div><span className="sample-count">{samples.length} samples</span></div>{samples.length ? <div className="weather-card-grid">{samples.map((sample, index) => {
    const score = sample.riskScore
    const band = score == null ? 'Unknown' : classifyRisk(score)
    return <article className="weather-point-card" key={`${sample.distanceKm}-${index}`}><div className="weather-point-head"><span className="checkpoint-dot" /><div><b>{sample.place}</b><small>{sample.time ? new Date(sample.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Time unavailable'}</small></div><span className={`risk-badge risk-${band.toLowerCase()}`}>{band}</span></div><div className="weather-point-values">{fields.map(([label, key, unit, Icon]) => <div key={key}><Icon size={14} /><span>{label}</span><b>{sample[key] == null ? '—' : `${Number(sample[key]).toFixed(key === 'vis' || key === 'temp' ? 1 : 0)}${unit ? ` ${unit}` : ''}`}</b></div>)}</div><div className="risk-explanation"><CloudFog size={14} /><span>{sample.riskExplanation || (score == null ? 'Fog score unavailable because weather values are incomplete.' : `Fog score ${score}/100. ${band} estimated risk from forecast conditions.`)}</span></div></article>
  })}</div> : <div className="empty-checkpoints">Weather samples appear here after route comparison.</div>}</section>
}
