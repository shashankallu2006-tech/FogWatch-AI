import axios from 'axios'
import { createHash } from 'node:crypto'
import { cached } from './cache.js'
import { scoreWeather, classifyRisk } from './risk.js'

const geocodingBase = process.env.GEOCODING_URL || 'https://geocoding-api.open-meteo.com/v1/search'
const forecastBase = process.env.FORECAST_URL || 'https://api.open-meteo.com/v1/forecast'
const routingBase = process.env.ROUTING_URL || 'https://router.project-osrm.org/route/v1/driving'
const envInt = (name, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) => {
  const value = Number(process.env[name])
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback
}
const sampleStepM = envInt('SAMPLE_STEP_METERS', 5000, 1000, 50_000)
const batchSize = envInt('WEATHER_BATCH_SIZE', 60, 1, 100)
const routeCacheMs = envInt('ROUTE_CACHE_SECONDS', 300) * 1000
const weatherCacheMs = envInt('WEATHER_CACHE_SECONDS', 600) * 1000
const http = axios.create({ timeout: envInt('PROVIDER_TIMEOUT_MS', 18000, 1000, 120_000), headers: { 'User-Agent': 'FogWatchAI/1.0 (route weather safety demo)' } })
const stableKey = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const numeric = value => Number.isFinite(value) ? value : null

export function decodePolyline(encoded, precision = 6) {
  let index = 0
  let latitude = 0
  let longitude = 0
  const coordinates = []
  const factor = 10 ** precision
  while (index < encoded.length) {
    let result = 0
    let shift = 0
    let byte
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5 } while (byte >= 0x20)
    latitude += result & 1 ? ~(result >> 1) : result >> 1
    result = 0; shift = 0
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5 } while (byte >= 0x20)
    longitude += result & 1 ? ~(result >> 1) : result >> 1
    coordinates.push([longitude / factor, latitude / factor])
  }
  return coordinates
}

export function distanceMeters(a, b) {
  const radians = Math.PI / 180
  const dLat = (b[1] - a[1]) * radians
  const dLon = (b[0] - a[0]) * radians
  const lat1 = a[1] * radians
  const lat2 = b[1] * radians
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
      const fraction = segment ? Math.min(1, (targetMeters - traveled) / segment) : 0
      return [start[0] + (end[0] - start[0]) * fraction, start[1] + (end[1] - start[1]) * fraction]
    }
    traveled += segment
  }
  return coordinates.at(-1)
}

export function sampleGeometry(coordinates, distanceM, stepM = sampleStepM) {
  let geometryLength = 0
  for (let i = 1; i < coordinates.length; i += 1) geometryLength += distanceMeters(coordinates[i - 1], coordinates[i])
  const distances = []
  for (let along = 0; along < distanceM; along += stepM) distances.push(along)
  if (!distances.length || distances.at(-1) !== distanceM) distances.push(distanceM)
  return distances.map(alongMeters => {
    const coordinate = pointAlongLine(coordinates, geometryLength * alongMeters / Math.max(1, distanceM))
    return { longitude: coordinate[0], latitude: coordinate[1], alongMeters, distanceKm: Math.round(alongMeters / 1000) }
  })
}

export async function geocode(place) {
  const coordinateMatch = place.trim().match(/^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (coordinateMatch) {
    const latitude = Number(coordinateMatch[1])
    const longitude = Number(coordinateMatch[2])
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { name: `Current location (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`, latitude, longitude }
  }
  const cacheKey = `geo:${place.trim().toLowerCase()}`
  return (await cached(cacheKey, 24 * 60 * 60 * 1000, async () => {
    const { data } = await http.get(geocodingBase, { params: { name: place, count: 1, language: 'en', format: 'json' } })
    const found = data.results?.[0]
    if (!found) throw Object.assign(new Error(`We couldn't find "${place}". Try a city or town name.`), { statusCode: 404, code: 'PLACE_NOT_FOUND' })
    return { name: [found.name, found.admin1, found.country].filter(Boolean).join(', '), latitude: found.latitude, longitude: found.longitude }
  })).value
}

export async function getRoutes(originText, destinationText) {
  const cacheKey = `routes:${stableKey([originText.trim().toLowerCase(), destinationText.trim().toLowerCase()])}`
  const cachedResult = await cached(cacheKey, routeCacheMs, async () => {
    const [origin, destination] = await Promise.all([geocode(originText), geocode(destinationText)])
    const coords = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`
    const { data } = await http.get(`${routingBase}/${coords}`, { params: { alternatives: envInt('OSRM_ALTERNATIVES', 3, 1, 3), overview: 'full', geometries: 'polyline6', steps: false } })
    if (data.code !== 'Ok' || !data.routes?.length) throw Object.assign(new Error('No drivable route was found between those places.'), { statusCode: 422, code: 'NO_ROUTE' })
    const candidates = data.routes.slice(0, 3)
    const maxTripDistanceKm = envInt('MAX_TRIP_DISTANCE_KM', 1000, 50, 3000)
    const maxTripDistanceM = maxTripDistanceKm * 1000
    if (candidates.some(route => !Number.isFinite(route.distance) || route.distance > maxTripDistanceM)) throw Object.assign(new Error(`This demo supports trips up to ${maxTripDistanceKm.toLocaleString()} km. Please choose a shorter route.`), { statusCode: 422, code: 'TRIP_TOO_LONG' })
    const routes = candidates.map((route, index) => {
      const coordinates = decodePolyline(route.geometry, 6)
      if (coordinates.length < 2) throw new Error('The routing service returned invalid route geometry.')
      return { id: `route-${index + 1}`, distanceMeters: Math.round(route.distance), durationSeconds: Math.round(route.duration), distanceKm: Math.round(route.distance / 1000), durationMinutes: Math.round(route.duration / 60), geometry: { type: 'LineString', coordinates }, samples: [] }
    }).sort((a, b) => a.durationSeconds - b.durationSeconds)
    routes.forEach((route, index) => { route.id = `route-${index + 1}` })
    return { origin, destination, routes }
  })
  return { ...cachedResult.value, cache: cachedResult.cache }
}

async function fetchForecastBatch(points, forecastTimes) {
  const key = `weather:${stableKey(points.map((point, index) => [point.latitude.toFixed(3), point.longitude.toFixed(3), forecastTimes[index]?.slice(0, 13)]))}`
  return (await cached(key, weatherCacheMs, async () => {
    const { data } = await http.get(forecastBase, { params: {
      latitude: points.map(point => point.latitude.toFixed(4)).join(','),
      longitude: points.map(point => point.longitude.toFixed(4)).join(','),
      hourly: 'visibility,relative_humidity_2m,temperature_2m,wind_speed_10m,cloud_cover,weather_code',
      forecast_days: 3, timezone: 'UTC',
    } })
    return Array.isArray(data) ? data : [data]
  })).value
}

export async function fetchWeather(points, forecastTimes = []) {
  const result = new Array(points.length)
  const batches = []
  for (let start = 0; start < points.length; start += batchSize) {
    batches.push({ start, points: points.slice(start, start + batchSize), times: points.slice(start, start + batchSize).map((_, index) => forecastTimes[start + index] || new Date().toISOString()) })
  }
  for (let offset = 0; offset < batches.length; offset += 4) {
    const resolved = await Promise.all(batches.slice(offset, offset + 4).map(async batch => ({ ...batch, locations: await fetchForecastBatch(batch.points, batch.times) })))
    resolved.forEach(({ start, points: chunk, times, locations }) => chunk.forEach((point, localIndex) => {
      const hourly = locations[localIndex]?.hourly
      if (!hourly?.time?.length) { result[start + localIndex] = { ...point, visibilityM: null, humidityPercent: null, temperatureC: null, windSpeedKmh: null, cloudCover: null, weatherCode: null, time: times[localIndex], risk: scoreWeather({}) }; return }
      const target = new Date(times[localIndex]).getTime()
      let hourIndex = 0
      let difference = Infinity
      hourly.time.forEach((time, index) => { const next = Math.abs(new Date(time).getTime() - target); if (next < difference) { difference = next; hourIndex = index } })
      const value = name => Number.isFinite(hourly[name]?.[hourIndex]) ? hourly[name][hourIndex] : null
      const weather = {
        ...point,
        visibilityM: value('visibility') == null ? null : Math.round(value('visibility')),
        humidityPercent: value('relative_humidity_2m') == null ? null : Math.round(value('relative_humidity_2m')),
        temperatureC: value('temperature_2m') == null ? null : Math.round(value('temperature_2m') * 10) / 10,
        windSpeedKmh: value('wind_speed_10m') == null ? null : Math.round(value('wind_speed_10m')),
        cloudCover: value('cloud_cover') == null ? null : Math.round(value('cloud_cover')),
        weatherCode: value('weather_code'),
        time: hourly.time[hourIndex] || times[localIndex],
      }
      weather.risk = scoreWeather(weather)
      result[start + localIndex] = weather
    }))
  }
  return result
}

function dangerSegments(samples) {
  const dangerous = samples.filter(sample => (sample.risk?.score ?? 0) >= 51)
  if (!dangerous.length) return []
  const segments = []
  for (const sample of dangerous) {
    const previous = segments.at(-1)
    if (previous && sample.distanceKm - previous.endKm <= Math.ceil(sampleStepM / 1000) + 1) {
      previous.endKm = sample.distanceKm
      previous.maxRisk = Math.max(previous.maxRisk, sample.risk.score)
      previous.points += 1
    } else segments.push({ startKm: sample.distanceKm, endKm: sample.distanceKm, maxRisk: sample.risk.score, points: 1 })
  }
  return segments.map(segment => ({ ...segment, riskLevel: classifyRisk(segment.maxRisk) }))
}

function summarize(route) {
  const scored = route.samples.filter(sample => Number.isFinite(sample.risk?.score))
  const visibilities = route.samples.map(sample => sample.visibilityM).filter(Number.isFinite)
  const averageVisibilityM = visibilities.length ? Math.round(visibilities.reduce((sum, value) => sum + value, 0) / visibilities.length) : null
  const averageRiskScore = scored.length ? Math.round(scored.reduce((sum, sample) => sum + sample.risk.score, 0) / scored.length) : null
  const dangerPoints = route.samples.filter(sample => (sample.risk?.score ?? 0) >= 51).length
  const publicSamples = route.samples.map(({ longitude, latitude, distanceKm, visibilityM, humidityPercent, temperatureC, windSpeedKmh, cloudCover, weatherCode, time, risk }) => ({ longitude, latitude, distanceKm, visibilityM, humidityPercent, temperatureC, windSpeedKmh, cloudCover, weatherCode, time, risk }))
  return { ...route, samples: publicSamples, averageVisibilityM, worstVisibilityM: visibilities.length ? Math.min(...visibilities) : null, averageRiskScore, riskLevel: averageRiskScore == null ? 'Unknown' : classifyRisk(averageRiskScore), dangerPoints, dangerSegments: dangerSegments(route.samples) }
}

export async function compareRoutes(originText, destinationText) {
  const cacheKey = `compare:${stableKey([originText.trim().toLowerCase(), destinationText.trim().toLowerCase()])}`
  const result = await cached(cacheKey, Math.min(routeCacheMs, weatherCacheMs), async () => {
    const { origin, destination, routes } = await getRoutes(originText, destinationText)
    const now = Date.now()
    const positions = routes.flatMap(route => sampleGeometry(route.geometry.coordinates, route.distanceMeters).map(point => ({ ...point, routeId: route.id, routeFraction: point.alongMeters / Math.max(1, route.distanceMeters) })))
    const times = positions.map(point => new Date(now + routes.find(route => route.id === point.routeId).durationSeconds * point.routeFraction * 1000).toISOString())
    const weather = await fetchWeather(positions, times)
    let cursor = 0
    const analyzed = routes.map(route => {
      const count = sampleGeometry(route.geometry.coordinates, route.distanceMeters).length
      const samples = weather.slice(cursor, cursor + count)
      cursor += count
      return summarize({ ...route, samples })
    })
    const fastestRoute = analyzed.reduce((best, route) => route.durationSeconds < best.durationSeconds ? route : best, analyzed[0])
    const scoredRoutes = analyzed.filter(route => route.averageRiskScore != null)
    const safestRoute = scoredRoutes.length ? scoredRoutes.reduce((best, route) => route.averageRiskScore < best.averageRiskScore ? route : best, scoredRoutes[0]) : fastestRoute
    const closeTime = fastestRoute.durationMinutes > 0 && Math.abs(safestRoute.durationMinutes - fastestRoute.durationMinutes) / fastestRoute.durationMinutes < .05
    const closeDistance = fastestRoute.distanceKm > 0 && Math.abs(safestRoute.distanceKm - fastestRoute.distanceKm) / fastestRoute.distanceKm < .03
    const similarRisk = Math.abs((safestRoute.averageRiskScore ?? 0) - (fastestRoute.averageRiskScore ?? 0)) < 8
    const comparable = safestRoute.id === fastestRoute.id || (closeTime && closeDistance && similarRisk)
    const recommendedRoute = comparable ? fastestRoute : safestRoute
    const timeAdded = Math.max(0, safestRoute.durationMinutes - fastestRoute.durationMinutes)
    const recommendation = analyzed.length < 2
      ? { routeId: fastestRoute.id, title: 'Only one route option was returned.', detail: 'There is no alternative route to compare. Review the forecast checkpoints and local road advisories before traveling.' }
      : scoredRoutes.length < 2
        ? { routeId: fastestRoute.id, title: 'Weather data is incomplete.', detail: 'Fog risk could not be compared for every route, so the fastest route is shown without a safety recommendation.' }
        : comparable
          ? { routeId: fastestRoute.id, title: 'Both routes have comparable conditions.', detail: 'Route distance, travel time, and estimated fog exposure are similar, so the fastest option is the practical choice.' }
          : { routeId: safestRoute.id, title: 'The lower-risk route has better forecast visibility.', detail: `It has an average fog score of ${safestRoute.averageRiskScore}/100 with ${safestRoute.dangerPoints} high-risk checkpoint${safestRoute.dangerPoints === 1 ? '' : 's'}; it adds about ${timeAdded} minute${timeAdded === 1 ? '' : 's'} compared with the fastest route. Review all route conditions before deciding.` }
    return { origin, destination, routes: analyzed, fastestRoute, safestRoute, lowerExposureRoute: safestRoute, recommendedRoute, recommendation, generatedAt: new Date().toISOString(), dataMode: 'live', dataSources: ['OSRM / OpenStreetMap', 'Open-Meteo'], sampleIntervalKm: sampleStepM / 1000, riskMethod: 'Deterministic weighted heuristic: visibility 55%, humidity 18%, wind 10%, cloud cover 9%, temperature 8%. Bands: Low 0–25, Moderate 26–50, High 51–75, Extreme 76–100. Not an official driving-safety standard.' }
  })
  return { ...result.value, cache: result.cache }
}

export function sanitizeWeatherSample(point) {
  const risk = scoreWeather(point)
  return { latitude: point.latitude, longitude: point.longitude, visibilityM: numeric(point.visibilityM), humidityPercent: numeric(point.humidityPercent), temperatureC: numeric(point.temperatureC), windSpeedKmh: numeric(point.windSpeedKmh), cloudCover: numeric(point.cloudCover), weatherCode: numeric(point.weatherCode), time: point.time, risk }
}
