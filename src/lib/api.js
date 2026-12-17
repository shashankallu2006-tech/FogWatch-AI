import axios from 'axios'

const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const api = axios.create({ baseURL: `${apiBase}/api`, timeout: 90_000, headers: { 'Content-Type': 'application/json' } })
api.interceptors.response.use(response => response, error => {
  const message = error.response?.data?.error?.message || error.response?.data?.error || error.message || 'FogWatch could not reach the service.'
  return Promise.reject(Object.assign(new Error(message), { status: error.response?.status, requestId: error.response?.data?.requestId }))
})

export async function requestComparison(origin, destination) { return (await api.post('/compare', { origin, destination })).data }
export async function requestRoutes(origin, destination) { return (await api.post('/routes', { origin, destination })).data }
export async function requestWeather(locations) { return (await api.post('/weather', { locations })).data }
export async function requestDemo() { return (await api.get('/demo')).data }
export async function requestTelanganaWeather() { return (await api.get('/telangana/weather')).data }
export async function requestIndiaWeather() { return (await api.get('/india/weather')).data }
