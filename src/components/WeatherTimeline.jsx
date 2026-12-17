import { useMemo, useState } from 'react'
const series = [
  { id: 'visibility', label: 'Visibility', key: 'vis', unit: 'km', color: '#3d83f6' },
  { id: 'humidity', label: 'Humidity', key: 'humidity', unit: '%', color: '#20a77a' },
  { id: 'temperature', label: 'Temperature', key: 'temp', unit: '°C', color: '#e59039' },
  { id: 'wind', label: 'Wind', key: 'wind', unit: 'km/h', color: '#8973d4' },
  { id: 'risk', label: 'Fog risk', key: 'riskScore', unit: '/100', color: '#de5b60' },
]
export default function WeatherTimeline({ samples }) {
  const [active, setActive] = useState('visibility')
  const current = series.find(item => item.id === active)
  const chartItems = useMemo(() => samples.map((sample, index) => ({ sample, index, value: Number(sample[current.key]) })).filter(item => Number.isFinite(item.value)), [samples, current.key])
  const values = chartItems.map(item => item.value)
  const points = useMemo(() => {
    if (!values.length) return ''
    const max = Math.max(...values), min = Math.min(...values), range = max - min || 1
    return chartItems.map(item => `${samples.length === 1 ? 300 : 30 + item.index * (540 / (samples.length - 1))},${140 - ((item.value - min) / range) * 96}`).join(' ')
  }, [chartItems, samples.length, values])
  return <section className="panel timeline-panel"><div className="panel-heading compact"><div><span className="eyebrow">FORECAST TREND</span><h3>Weather timeline</h3></div><span className="sample-count">Interactive</span></div><div className="chart-tabs" role="tablist" aria-label="Weather metric">{series.map(item => <button key={item.id} role="tab" aria-selected={active === item.id} className={active === item.id ? 'active' : ''} onClick={() => setActive(item.id)}>{item.label}</button>)}</div>{values.length > 1 ? <div className="chart-wrap"><svg viewBox="0 0 600 175" role="img" aria-label={`${current.label} across route checkpoints`}><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={current.color} stopOpacity=".22" /><stop offset="1" stopColor={current.color} stopOpacity="0" /></linearGradient></defs><path d="M30 160H570M30 110H570M30 60H570M30 10H570" className="chart-grid"/><path className="chart-area" d={`M ${points.replaceAll(' ', ' L ')} L 570 160 L 30 160 Z`} fill="url(#chart-fill)"/><polyline points={points} fill="none" stroke={current.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{chartItems.map(({ sample, value }, index) => { const point = points.split(' ')[index]; return <circle key={`${sample.distanceKm}-${index}`} cx={point.split(',')[0]} cy={point.split(',')[1]} r="5" fill={current.color}><title>{sample.place}: {value} {current.unit}</title></circle> })}</svg><div className="chart-labels">{samples.filter((_, index) => index % Math.max(1, Math.ceil(samples.length / 5)) === 0).map(sample => <span key={sample.distanceKm}>{sample.distanceKm} km</span>)}</div></div> : <div className="empty-checkpoints">Compare a route with at least two weather samples to see its trend.</div>}<div className="chart-summary"><span className="chart-key" style={{ background: current.color }} /> {current.label} at {values.length} checkpoint{values.length === 1 ? '' : 's'} <b>{values.length ? `${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)} ${current.unit}` : '—'}</b></div></section>
}
