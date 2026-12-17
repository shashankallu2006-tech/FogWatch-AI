import { useEffect, useId, useState } from 'react'
import { ArrowDownUp, LoaderCircle, LocateFixed, MapPin, Search } from 'lucide-react'
import { searchPlaces } from '../lib/places'

function PlaceField({ label, value, onChange, icon }) {
  const listId = useId()
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const query = value.trim()
    if (query.length < 3) { setResults([]); return undefined }
    const timer = setTimeout(async () => {
      setBusy(true)
      try { setResults(await searchPlaces(query)); setOpen(true) } catch { setResults([]) } finally { setBusy(false) }
    }, 450)
    return () => clearTimeout(timer)
  }, [value])
  return <div className="place-field">{icon}<input aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={open && results.length > 0} aria-controls={listId} placeholder={label} value={value} maxLength={100} onChange={event => onChange(event.target.value.slice(0, 100))} onFocus={() => results.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 140)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }} />{busy && <LoaderCircle size={15} className="spin" aria-label="Searching places" />}{open && results.length > 0 && <div className="suggestions" role="listbox" id={listId}>{results.map((result, index) => <button type="button" role="option" aria-selected="false" key={`${result.lat}-${result.lng}-${index}`} onMouseDown={() => { onChange(result.label.trim().slice(0, 100)); setOpen(false) }}>{result.label}</button>)}</div>}</div>
}

export default function RouteSearch({ onCompare, loading, from, setFrom, to, setTo, onLocation }) {
  function submit(event) {
    event.preventDefault()
    onCompare(from, to)
  }
  return <form className="search-card" onSubmit={submit}><div className="search-heading"><div><span className="eyebrow">PLAN YOUR JOURNEY</span><h2>Where are you headed?</h2></div><button className="text-button" type="button" onClick={onLocation}><LocateFixed size={16} /> Use my location</button></div><div className="search-row"><PlaceField label="Starting point" value={from} onChange={setFrom} icon={<span className="origin-dot" />} /><button type="button" className="swap-button" aria-label="Swap starting point and destination" onClick={() => { setFrom(to); setTo(from) }}><ArrowDownUp size={16} /></button><PlaceField label="Destination" value={to} onChange={setTo} icon={<MapPin size={17} color="#ef8a65" />} /><button className="primary-button" type="submit" disabled={loading || !from.trim() || !to.trim()}>{loading ? <LoaderCircle className="spin" size={17} /> : <Search size={17} />} {loading ? 'Comparing routes…' : 'Compare routes'}</button></div></form>
}
