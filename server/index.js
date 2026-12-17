import 'dotenv/config'
import express from 'express'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { cacheStats } from './cache.js'
import { compareRoutes, fetchWeather, getRoutes, sampleGeometry } from './services.js'
import { telanganaLocations } from './telangana-locations.js'
import { indiaLocations } from './india-locations.js'

async function weatherTable() {
  if (!process.env.WEATHER_TABLE) return null
  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb')
  return DynamoDBDocumentClient.from(new DynamoDBClient({}))
}

const app = express()
const port = Number(process.env.PORT || 3000)
const here = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(here, '..')
const distPath = path.join(projectRoot, 'dist')
const demoPath = path.join(projectRoot, 'src', 'data', 'demo.json')

app.disable('x-powered-by')
app.use(express.json({ limit: '100kb' }))
app.use((req, res, next) => {
  req.requestId = randomUUID()
  res.setHeader('X-Request-Id', req.requestId)
  const startedAt = Date.now()
  res.on('finish', () => console.log(JSON.stringify({ level: 'info', event: 'http_request', requestId: req.requestId, method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - startedAt })))
  next()
})

function tripInput(req, res) {
  const origin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : ''
  const destination = typeof req.body?.destination === 'string' ? req.body.destination.trim() : ''
  if (!origin || !destination || origin.length > 100 || destination.length > 100) {
    res.status(400).json({ error: { code: 'INVALID_TRIP', message: 'Enter an origin and destination, each no longer than 100 characters.' } })
    return null
  }
  if (origin.toLowerCase() === destination.toLowerCase()) {
    res.status(400).json({ error: { code: 'SAME_PLACE', message: 'Choose two different places.' } })
    return null
  }
  return { origin, destination }
}

async function routeHandler(req, res, next) {
  const input = tripInput(req, res)
  if (!input) return
  try {
    const result = await getRoutes(input.origin, input.destination)
    res.json({ ...result, generatedAt: new Date().toISOString(), dataMode: 'live' })
  } catch (error) { next(error) }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'fogwatch-api', cache: cacheStats() }))
app.get('/api/telangana/weather', async (_req, res, next) => {
  try {
    if (process.env.WEATHER_TABLE) {
      const { GetCommand } = await import('@aws-sdk/lib-dynamodb')
      const saved = await (await weatherTable()).send(new GetCommand({ TableName: process.env.WEATHER_TABLE, Key: { reportId: 'telangana-latest' } }))
      if (saved.Item) { res.setHeader('Cache-Control', 'public, max-age=60'); return res.json(saved.Item.report) }
    }
    const locations = telanganaLocations.map(({ district, latitude, longitude }) => ({ district, latitude, longitude }))
    const samples = await fetchWeather(locations, locations.map(() => new Date().toISOString()))
    res.setHeader('Cache-Control', 'public, max-age=300')
    const report = { districts: samples, generatedAt: new Date().toISOString(), dataMode: 'live', dataSources: ['Open-Meteo forecast grid'] }
    if (process.env.WEATHER_TABLE) {
      const { PutCommand } = await import('@aws-sdk/lib-dynamodb')
      await (await weatherTable()).send(new PutCommand({ TableName: process.env.WEATHER_TABLE, Item: { reportId: 'telangana-latest', updatedAt: report.generatedAt, report } }))
    }
    res.json(report)
  } catch (error) { next(error) }
})
app.get('/api/india/weather', async (_req, res, next) => {
  try {
    if (process.env.WEATHER_TABLE) {
      const { GetCommand } = await import('@aws-sdk/lib-dynamodb')
      const saved = await (await weatherTable()).send(new GetCommand({ TableName: process.env.WEATHER_TABLE, Key: { reportId: 'india-latest' } }))
      if (saved.Item) { res.setHeader('Cache-Control', 'public, max-age=60'); return res.json(saved.Item.report) }
    }
    const locations = indiaLocations.map(({ state, location, latitude, longitude }) => ({ state, location, district: state, latitude, longitude }))
    const samples = await fetchWeather(locations, locations.map(() => new Date().toISOString()))
    const report = { districts: samples, generatedAt: new Date().toISOString(), dataMode: 'live', dataSources: ['Open-Meteo forecast grid'], coverage: 'State and union territory capital areas' }
    if (process.env.WEATHER_TABLE) {
      const { PutCommand } = await import('@aws-sdk/lib-dynamodb')
      await (await weatherTable()).send(new PutCommand({ TableName: process.env.WEATHER_TABLE, Item: { reportId: 'india-latest', updatedAt: report.generatedAt, report } }))
    }
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(report)
  } catch (error) { next(error) }
})
app.post(['/api/routes', '/routes'], routeHandler)

async function weatherHandler(req, res, next) {
  try {
    let points = req.body?.locations
    if (!Array.isArray(points) && Array.isArray(req.body?.routes)) {
      const validRoutes = req.body.routes.every(route => Array.isArray(route.geometry?.coordinates) && route.geometry.coordinates.length >= 2 && Number.isFinite(Number(route.distanceMeters)) && Number(route.distanceMeters) > 0)
      if (!validRoutes) return res.status(400).json({ error: { code: 'INVALID_ROUTES', message: 'Each route needs a LineString geometry and a positive distance.' } })
      points = req.body.routes.flatMap(route => sampleGeometry(route.geometry?.coordinates || [], Number(route.distanceMeters) || 0))
    }
    if (!Array.isArray(points) || points.length < 1 || points.length > 600) {
      return res.status(400).json({ error: { code: 'INVALID_LOCATIONS', message: 'Provide between 1 and 600 weather locations.' } })
    }
    const valid = points.every(point => Number.isFinite(point.latitude) && Number.isFinite(point.longitude) && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180)
    if (!valid) return res.status(400).json({ error: { code: 'INVALID_COORDINATES', message: 'Every location needs a valid latitude and longitude.' } })
    const times = points.map(point => point.time || new Date().toISOString())
    const weather = await fetchWeather(points, times)
    return res.json({ samples: weather, generatedAt: new Date().toISOString(), dataMode: 'live', dataSources: ['Open-Meteo'], cache: 'BATCHED' })
  } catch (error) { next(error) }
}
app.post(['/api/weather', '/weather'], weatherHandler)

async function compareHandler(req, res, next) {
  const input = tripInput(req, res)
  if (!input) return
  try { res.json(await compareRoutes(input.origin, input.destination)) } catch (error) { next(error) }
}
app.post(['/api/compare', '/compare'], compareHandler)

async function demoHandler(_req, res, next) {
  try { res.setHeader('Cache-Control', 'public, max-age=300'); res.json(JSON.parse(await readFile(demoPath, 'utf8'))) } catch (error) { next(error) }
}
app.get(['/api/demo', '/demo'], demoHandler)

app.use(['/api', '/routes', '/weather', '/compare', '/demo', '/telangana', '/india'], (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found.' }, requestId: req.requestId }))
app.use((error, req, res, _next) => {
  const status = error.statusCode || error.status || (error.response || error.request ? 502 : 500)
  const providerMessage = error.response?.data?.reason || error.response?.data?.message
  const message = providerMessage || (error.code === 'ECONNABORTED' ? 'A weather or routing provider timed out. Please try again.' : error.message || 'FogWatch could not complete this request.')
  console.error(JSON.stringify({ level: 'error', event: 'api_error', requestId: req.requestId, code: error.code || 'INTERNAL_ERROR', message, upstreamStatus: error.response?.status }))
  if (res.headersSent) return
  res.status(status).json({ error: { code: error.code || 'UPSTREAM_ERROR', message, retryable: status >= 500 }, requestId: req.requestId })
})

if (!process.env.AWS_LAMBDA_FUNCTION_NAME) app.use(express.static(distPath, { index: false, maxAge: '1h' }))
app.use((req, res) => {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' }, requestId: req.requestId })
  if (req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts('html')) return res.sendFile(path.join(distPath, 'index.html'))
  return res.status(404).send('Not found')
})

if (!process.env.AWS_LAMBDA_FUNCTION_NAME) app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(JSON.stringify({ level: 'info', event: 'server_started', port, host: process.env.HOST || '127.0.0.1' }))) 
  export default app
