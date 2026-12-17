import { motion } from 'framer-motion'
import { Activity, CloudFog, CloudSun, Clock3, Eye, Map, Navigation, ShieldCheck } from 'lucide-react'
import { classifyRisk } from '../lib/risk'
const Card = ({ icon: Icon, label, value, detail, tint, index, loading }) => <motion.div className="metric-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .32, delay: index * .045 }} aria-busy={loading}><div className={`metric-icon ${tint}`}><Icon size={19} /></div><div className="metric-copy"><span>{label}</span><strong>{loading ? <span className="metric-skeleton skeleton" aria-label="Updating" /> : value}</strong><small>{loading ? <span className="detail-skeleton skeleton" /> : detail}</small></div></motion.div>
export default function DashboardCards({ fastest, safest, selected, mode, updatedAt, loading }) {
  const risk = selected?.averageRiskScore ?? 0
  const band = selected ? classifyRisk(risk) : 'Unknown'
  const vis = selected?.averageVisibility == null ? '—' : `${selected.averageVisibility.toFixed(1)} km`
  const timeDiff = Math.max(0, (safest?.durationMinutes || 0) - (fastest?.durationMinutes || 0))
  const values = [
    [Navigation, 'Fastest route', fastest?.duration || '—', `${fastest?.distance || '—'} · ${fastest?.eta || 'ETA pending'}`, 'blue-tint'],
    [ShieldCheck, 'Lowest fog risk', safest?.duration || '—', `${safest?.safe ?? '—'}/100 estimated score`, 'green-tint'],
    [Eye, 'Average visibility', vis, 'Across selected checkpoints', 'sky-tint'],
    [CloudFog, 'Fog score', `${risk}/100`, `${band} estimated risk`, 'amber-tint'],
    [Activity, 'Travel time tradeoff', `${timeDiff} min`, 'Safest option vs. fastest', 'violet-tint'],
    [Map, 'Danger points', String(selected?.dangerPoints ?? '—'), 'High or extreme checkpoints', 'red-tint'],
    [Clock3, 'Weather updated', updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—', mode === 'demo' ? 'Saved fixture timestamp' : 'Forecast generated', 'sky-tint'],
    [CloudSun, 'Route distance', fastest?.distance || '—', `Selected route ${selected?.distance || '—'}`, 'blue-tint'],
  ]
  return <section className="metrics-grid dashboard-cards" aria-label="Route summary">{values.map(([icon, label, value, detail, tint], index) => <Card key={label} {...{ icon, label, value, detail, tint, index, loading }} />)}</section>
}
