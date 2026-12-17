import { useEffect, useState } from 'react'
import { ArrowDownUp, MapPin, LocateFixed, Search, LoaderCircle } from 'lucide-react'
import { searchPlaces } from '../lib/places'
function PlaceField({ label, value, onChange, icon }) {
 const [results,setResults]=useState([]),[busy,setBusy]=useState(false),[open,setOpen]=useState(false)
 useEffect(()=>{const timer=setTimeout(async()=>{if(value.length<3)return;setBusy(true);try{setResults(await searchPlaces(value));setOpen(true)}catch{setResults([])}finally{setBusy(false)}},450);return()=>clearTimeout(timer)},[value])
 return <div className="place-field">{icon}<input aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)} onFocus={()=>results.length&&setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)}/>{busy&&<LoaderCircle size={15} className="spin"/>}{open&&results.length>0&&<div className="suggestions">{results.map((r,i)=><button key={i} onMouseDown={()=>{onChange(r.label);setOpen(false)}}>{r.label}</button>)}</div>}</div>
}
export default function RouteSearch({ onCompare, loading, from, setFrom, to, setTo, onLocation }) {
 return <section className="search-card"><div className="search-heading"><div><span className="eyebrow">PLAN YOUR JOURNEY</span><h2>Where are you headed?</h2></div><button className="text-button" onClick={onLocation}><LocateFixed size={16}/> Use my location</button></div><div className="search-row"><PlaceField label="Starting point" value={from} onChange={setFrom} icon={<span className="origin-dot"/>}/><button className="swap-button" aria-label="Swap locations" onClick={()=>{setFrom(to);setTo(from)}}><ArrowDownUp size={16}/></button><PlaceField label="Destination" value={to} onChange={setTo} icon={<MapPin size={17} color="#ef8a65"/>}/><button className="primary-button" onClick={onCompare} disabled={loading}>{loading?<LoaderCircle className="spin" size={17}/>:<Search size={17}/>} Compare routes</button></div></section>
}
