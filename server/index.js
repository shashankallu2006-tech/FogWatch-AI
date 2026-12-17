import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const port = Number(process.env.PORT || 3000)
const here = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(here, '..')
const distPath = path.join(projectRoot, 'dist')
const geocodingBase = process.env.GEOCODING_URL || 'https://geocoding-api.open-meteo.com/v1/search'
const forecastBase = process.env.FORECAST_URL || 'https://api.open-meteo.com/v1/forecast'
const routingBase = process.env.ROUTING_URL || 'https://router.project-osrm.org/route/v1/driving'

app.disable('x-powered-by')
app.use(express.json({ limit: '20kb' }))

async function fetchJson(url, provider) {
  let response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(18_000), headers: { 'User-Agent': 'FogWatchAI/0.1 (hackathon safety demo)' } })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error(`${provider} timed out. Please try again.`)
    throw new Error(`${provider} could not be reached. Check the server's outbound internet connection.`)
  }
  if (!response.ok) throw new Error(`${provider} returned HTTP ${response.status}. Please retry shortly.`)
  return response.json()
}

async function geocode(place) {
  const url = new URL(geocodingBase)
  url.search = new URLSearchParams({ name: place, count: '1', language: 'en', format: 'json' })
  const data = await fetchJson(url, 'Open-Meteo Geocoding')
  const found = data.results?.[0]
  if (!found) throw new Error(`We couldn't find "${place}". Try a city or town name.`)
  return { name: [found.name, found.admin1, found.country].filter(Boolean).join(', '), latitude: found.latitude, longitude: found.longitude }
}

function distanceMeters(a, b) {
  const rad = Math.PI / 180
  const dLat = (b[1] - a[1]) * rad
  const dLon = (b[0] - a[0]) * rad
  const lat1 = a[1] * rad
  const lat2 = b[1] * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function pointAlongLine(coordinates, targetMeters) {
  let traveled = 0
  for (let index = 1; index < coordinates.length; index += 1) {
    const start = coordinates[index - 1]
    const end = coordinates[index]
    const segment = distanceMeters(start, end)
    if (traveled + segment >= targetMeters || index === coordinates.length - 1) {
      const fraction = segment === 0 ? 0 : Math.min(1, (targetMeters - traveled) / segment)
      return [start[0] + (end[0] - start[0]) * fraction, start[1] + (end[1] - start[1]) * fraction]
    }
    traveled += segment
  }
  return coordinates.at(-1)
}

function sampleRoute(route) {
  const coordinates = route.geometry.coordinates
  let geometryMeters = 0
  for (let index = 1; index < coordinates.length; index += 1) geometryMeters += distanceMeters(coordinates[index - 1], coordinates[index])
  const count = Math.min(7, Math.max(2, Math.ceil(route.distance / 25_000) + 1))
  return Array.from({ length: count }, (_, index) => {
    const fraction = index / (count - 1)
    const alongMeters = route.distance * fraction
    const [longitude, latitude] = pointAlongLine(coordinates, geometryMeters * fraction)
    return { longitude, latitude, alongMeters, distanceKm: Math.round(alongMeters / 1000) }
  })
}

function visibilityRisk(visibilityM) {
  if (!Number.isFinite(visibilityM)) return null
  if (visibilityM < 50) return 100
  if (visibilityM < 200) return 80
  if (visibilityM < 1000) return 55
  return 20
}

function riskBand(score) {
  if (score == null) return 'Unknown'
  if (score >= 90) return 'Extreme'
  if (score >= 70) return 'High'
  if (score >= 40) return 'Moderate'
  return 'Low'
}

function nearestHour(hourly, targetDate) {
  let bestIndex = -1
  let bestDifference = Infinity
  for (let index = 0; index < (hourly.time || []).length; index += 1) {
    const difference = Math.abs(new Date(hourly.time[index]).getTime() - targetDate.getTime())
    if (difference < bestDifference) {
      bestDifference = difference
      bestIndex = index
    }
  }
  return bestIndex
}

async function fetchWeather(samples, routeDurationSeconds) {
  if (!samples.length) return []
  const url = new URL(forecastBase)
  const params = new URLSearchParams({
    latitude: samples.map((sample) => sample.latitude.toFixed(5)).join(','),
    longitude: samples.map((sample) => sample.longitude.toFixed(5)).join(','),
    hourly: 'visibility,relative_humidity_2m,temperature_2m,wind_speed_10m',
    forecast_days: '2',
    timezone: 'UTC',
  })
  url.search = params
  const payload = await fetchJson(url, 'Open-Meteo Forecast')
  const locations = Array.isArray(payload) ? payload : [payload]
  const now = Date.now()
  return samples.map((sample, index) => {
    const hourly = locations[index]?.hourly
    if (!hourly?.time?.length) return { ...sample, visibilityM: null, humidityPercent: null, temperatureC: null, windSpeedKmh: null, riskScore: null, time: null }
    const arrival = new Date(now + routeDurationSeconds * 1000 * (sample.alongMeters / Math.max(1, sample.routeDistanceMeters)))
    const hourIndex = nearestHour(hourly, arrival)
    const value = (key) => Number.isFinite(hourly[key]?.[hourIndex]) ? hourly[key][hourIndex] : null
    return {
      ...sample,
      visibilityM: value('visibility') == null ? null : Math.round(value('visibility')),
      humidityPercent: value('relative_humidity_2m') == null ? null : Math.round(value('relative_humidity_2m')),
      temperatureC: value('temperature_2m') == null ? null : Math.round(value('temperature_2m') * 10) / 10,
      windSpeedKmh: value('wind_speed_10m') == null ? null : Math.round(value('wind_speed_10m')),
      riskScore: visibilityRisk(value('visibility')),
      time: hourly.time[hourIndex]?.replace('T', ' ') || null,
    }
  })
}

function summarizeRoute(route, index, weatherSamples) {
  const scores = weatherSamples.map((sample) => sample.riskScore).filter(Number.isFinite)
  const averageRiskScore = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null
  const visibilities = weatherSamples.map((sample) => sample.visibilityM).filter(Number.isFinite)
  const worstVisibilityM = visibilities.length ? Math.min(...visibilities) : null
  const id = `route-${index + 1}`
  const explanation = averageRiskScore == null
    ? 'Weather visibility was unavailable for this route, so FogWatch cannot estimate its fog exposure.'
    : `${scores.length} forecast samples; lowest sampled visibility was ${worstVisibilityM} m. This is a grid-based estimate, not a road sensor reading.`
  return {
    id,
    geometry: route.geometry,
    distanceKm: Math.round(route.distance / 1000),
    durationMinutes: Math.round(route.duration / 60),
    averageRiskScore,
    riskBand: riskBand(averageRiskScore),
    worstVisibilityM,
    samples: weatherSamples.map(({ longitude, latitude, distanceKm, visibilityM, humidityPercent, temperatureC, windSpeedKmh, time }) => ({ longitude, latitude, distanceKm, visibilityM, humidityPercent, temperatureC, windSpeedKmh, time })),
    explanation,
  }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'fogwatch-api' }))

app.post('/api/compare', async (req, res) => {
  const originText = typeof req.body?.origin === 'string' ? req.body.origin.trim() : ''
  const destinationText = typeof req.body?.destination === 'string' ? req.body.destination.trim() : ''
  if (!originText || !destinationText || originText.length > 100 || destinationText.length > 100) {
    return res.status(400).json({ error: 'Enter an origin and destination, each no longer than 100 characters.' })
  }
  if (originText.toLowerCase() === destinationText.toLowerCase()) return res.status(400).json({ error: 'Choose two different places.' })

  try {
    const [origin, destination] = await Promise.all([geocode(originText), geocode(destinationText)])
    const coords = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`
    const routeUrl = new URL(`${routingBase}/${coords}`)
    routeUrl.search = new URLSearchParams({ alternatives: '2', overview: 'full', geometries: 'geojson', steps: 'false' })
    const routeData = await fetchJson(routeUrl, 'OSRM routing')
    if (routeData.code !== 'Ok' || !routeData.routes?.length) throw new Error('No drivable route was found between those places.')

    const rawRoutes = routeData.routes.slice(0, 2).sort((a, b) => a.duration - b.duration)
    const summaries = await Promise.all(rawRoutes.map(async (route, index) => {
      const points = sampleRoute(route).map((sample) => ({ ...sample, routeDistanceMeters: route.distance }))
      const weatherSamples = await fetchWeather(points, route.duration)
      return summarizeRoute(route, index, weatherSamples)
    }))
    const fastestRoute = summaries.reduce((best, route) => route.durationMinutes < best.durationMinutes ? route : best, summaries[0])
    const weathered = summaries.filter((route) => route.averageRiskScore != null)
    const lowerExposureRoute = weathered.length ? weathered.reduce((best, route) => route.averageRiskScore < best.averageRiskScore ? route : best, weathered[0]) : fastestRoute

    let recommendation
    if (summaries.length < 2) {
      recommendation = { title: 'Only one route option was returned.', detail: 'FogWatch cannot compare a lower-exposure alternative for this trip.', routeId: fastestRoute.id }
    } else if (weathered.length < 2) {
      recommendation = { title: 'Fog exposure could not be compared.', detail: 'Visibility data was unavailable for at least one route. Check local conditions before traveling.', routeId: fastestRoute.id }
    } else if (fastestRoute.id === lowerExposureRoute.id || fastestRoute.averageRiskScore - lowerExposureRoute.averageRiskScore < 5) {
      recommendation = { title: 'No clear fog-exposure difference between routes.', detail: 'The fastest route also has similar estimated visibility risk in the available samples.', routeId: fastestRoute.id }
    } else {
      recommendation = { title: 'One route has lower estimated fog exposure.', detail: `The lower-exposure option adds about ${Math.max(0, lowerExposureRoute.durationMinutes - fastestRoute.durationMinutes)} minutes versus the fastest route. Compare the sampled conditions before deciding.`, routeId: lowerExposureRoute.id }
    }

    return res.json({
      origin,
      destination,
      fastestRoute,
      lowerExposureRoute,
      recommendation,
      riskMethod: 'Visibility-only demo heuristic: under 50 m = extreme; 50–199 m = high; 200–999 m = moderate; 1,000 m or more = low.',
      generatedAt: new Date().toISOString(),
      dataSources: ['OSRM / OpenStreetMap', 'Open-Meteo'],
    })
  } catch (error) {
    console.error('Route comparison failed:', error.message)
    return res.status(502).json({ error: error.message || 'Route comparison failed. Please try again.' })
  }
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }))
app.use(express.static(distPath, { index: false, maxAge: '1h' }))
app.use((req, res) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts('html')) return res.sendFile(path.join(distPath, 'index.html'))
  return res.status(404).send('Not found')
})

app.listen(port, '127.0.0.1', () => console.log(`FogWatch server listening on 127.0.0.1:${port}`))
