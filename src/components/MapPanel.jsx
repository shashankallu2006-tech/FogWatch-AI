import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import { riskColor } from '../lib/risk'
function FitRoutes({ routes }) { const map=useMap(); useEffect(()=>{ if(routes.length) map.fitBounds(routes.flatMap(r=>r.points),{padding:[32,32]}) },[routes,map]); return null }
export default function MapPanel({ routes, selected, onSelect, origin, dark }) {
 return <MapContainer center={[17.68,79.04]} zoom={8} scrollWheelZoom={false} className="map">
   <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url={`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png`} />
   <FitRoutes routes={routes}/>
   {routes.map(r=><Polyline key={r.id} positions={r.points} pathOptions={{className:r.name==='Fastest route'?'fastest-route-line':'lower-risk-route-line',color:r.color,weight:selected===r.id?6:4,opacity:selected===r.id ? .95 : .66,dashArray:r.name==='Fastest route'?'8 7':null}} eventHandlers={{click:()=>onSelect(r.id)}} />)}
   {routes.flatMap(r=>r.samples.map((p,i)=><CircleMarker key={`${r.id}-${i}`} center={[p.lat,p.lng]} radius={7} pathOptions={{className:'weather-marker',color:'#fff',weight:2,fillColor:riskColor(p.vis),fillOpacity:1}}><Popup><strong>{p.place}</strong><br/>Visibility {p.vis == null ? 'Unavailable' : `${p.vis} km`} · Humidity {p.humidity == null ? 'Unavailable' : `${p.humidity}%`}<br/>{p.time}</Popup></CircleMarker>))}
   <CircleMarker center={origin || [17.385,78.4867]} radius={7} pathOptions={{color:'#fff',weight:3,fillColor:'#397cf6',fillOpacity:1}}><Popup>Your starting point</Popup></CircleMarker>
 </MapContainer>
}

