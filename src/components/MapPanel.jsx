import { divIcon } from 'leaflet'
import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { riskColor } from '../lib/risk'

function FitRoutes({ routes }) {
  const map = useMap()
  useEffect(() => {
    const coordinates = routes.flatMap(route => route.points || [])
    if (coordinates.length) map.fitBounds(coordinates, { padding: [34, 34], maxZoom: 11 })
  }, [routes, map])
  return null
}

function ZoomListener({ onZoom }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) })
  return null
}

function SampleLayer({ routes }) {
  const [zoom, setZoom] = useState(8)
  const samples = routes.flatMap(route => route.samples.map(sample => ({ ...sample, routeName: route.name, routeColor: route.color }))).filter(sample => Number.isFinite(sample.lat) && Number.isFinite(sample.lng))
  const clustered = useMemo(() => {
    const cell = zoom < 8 ? .12 : zoom < 10 ? .045 : .008
    const map = new Map()
    for (const sample of samples) {
      const key = `${Math.floor(sample.lat / cell)}:${Math.floor(sample.lng / cell)}`
      const bucket = map.get(key) || []
      bucket.push(sample); map.set(key, bucket)
    }
    return [...map.values()].map(group => ({ group, center: [group.reduce((sum, point) => sum + point.lat, 0) / group.length, group.reduce((sum, point) => sum + point.lng, 0) / group.length] }))
  }, [samples, zoom])
  return <><ZoomListener onZoom={setZoom} />{samples.map((point, index) => <CircleMarker key={`heat-${point.routeName}-${index}`} center={[point.lat, point.lng]} radius={zoom < 8 ? 12 : 9} pathOptions={{ stroke: false, fillColor: riskColor(point.vis), fillOpacity: .12, interactive: false }} />)}{clustered.map(({ group, center }, index) => group.length > 1 && zoom < 11 ? <Marker key={`cluster-${index}`} position={center} icon={divIcon({ className: 'fw-cluster-icon', html: `<span>${group.length}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] })}><Popup><strong>{group.length} weather checkpoints</strong><ul className="cluster-popup-list">{group.slice(0, 8).map((point, i) => <li key={i}>{point.place} · {point.vis == null ? 'visibility unavailable' : `${point.vis.toFixed(1)} km`} · {point.riskLevel}</li>)}</ul></Popup></Marker> : group.map((point, pointIndex) => <CircleMarker key={`sample-${point.routeName}-${index}-${pointIndex}`} center={[point.lat, point.lng]} radius={7} pathOptions={{ className: 'weather-marker', color: '#fff', weight: 2, fillColor: riskColor(point.vis), fillOpacity: 1 }}><Popup><strong>{point.place}</strong><br />{point.routeName}<br />Visibility {point.vis == null ? 'Unavailable' : `${point.vis.toFixed(1)} km`} · Humidity {point.humidity == null ? 'Unavailable' : `${point.humidity}%`}<br />Temperature {point.temp ?? '—'}°C · Wind {point.wind ?? '—'} km/h<br />Cloud cover {point.cloudCover ?? '—'}% · Code {point.weatherCode ?? '—'} · {point.time ? new Date(point.time).toLocaleString() : 'Time unavailable'}<br />Fog score {point.riskScore ?? '—'}/100 · {point.riskLevel}</Popup></CircleMarker>))}</>
}

export default function MapPanel({ routes, selected, onSelect, origin, currentLocation, dark }) {
  return <MapContainer center={origin || [17.68, 79.04]} zoom={8} scrollWheelZoom className="map" zoomControl>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · CARTO' url={`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png?key=YOUR_KEY`} />
    <FitRoutes routes={routes} />
    {routes.map(route => <Polyline key={route.id} positions={route.points} pathOptions={{ className: route.isFastest ? 'fastest-route-line' : 'lower-risk-route-line', color: route.color, weight: selected === route.id ? 6 : 4, opacity: selected === route.id ? .96 : .7, dashArray: route.isFastest ? '9 7' : undefined }} eventHandlers={{ click: () => onSelect(route.id) }}><Popup><strong>{route.name}</strong><br />{route.distance} · {route.duration}<br />Average visibility {route.averageVisibility == null ? 'Unavailable' : `${route.averageVisibility.toFixed(1)} km`}<br />Fog score {route.averageRiskScore ?? 'Unavailable'}/100 · {route.dangerPoints} high-risk points</Popup></Polyline>)}
    <SampleLayer routes={routes} />
    <CircleMarker center={currentLocation || origin || [17.385, 78.4867]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#3178e8', fillOpacity: 1, className: 'current-location-marker' }}><Popup>{currentLocation ? 'Your current location' : 'Trip starting point'}</Popup></CircleMarker>
  </MapContainer>
}
