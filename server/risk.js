const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value))

export function classifyRisk(score) {
  if (score >= 76) return 'Extreme'
  if (score >= 51) return 'High'
  if (score >= 26) return 'Moderate'
  return 'Low'
}

export function scoreWeather(sample) {
  const observed = [sample.visibilityM, sample.humidityPercent, sample.temperatureC, sample.windSpeedKmh, sample.cloudCover].some(Number.isFinite)
  if (!observed) return { score: null, riskLevel: 'Unknown', explanation: 'Fog risk is unavailable because no weather readings were returned for this checkpoint.', factors: [] }
  const visibilityM = sample.visibilityM
  const visibilityRisk = !Number.isFinite(visibilityM) ? 45 : visibilityM < 200 ? 100 : visibilityM < 500 ? 88 : visibilityM < 1000 ? 72 : visibilityM < 5000 ? 52 : visibilityM < 10000 ? 28 : 8
  const humidityRisk = Number.isFinite(sample.humidityPercent) ? clamp((sample.humidityPercent - 55) * 2.2) : 35
  const temperatureRisk = Number.isFinite(sample.temperatureC) ? (sample.temperatureC <= 16 ? 72 : sample.temperatureC <= 21 ? 55 : sample.temperatureC <= 25 ? 30 : 12) : 35
  const windRisk = Number.isFinite(sample.windSpeedKmh) ? clamp((18 - sample.windSpeedKmh) * 5) : 35
  const cloudRisk = Number.isFinite(sample.cloudCover) ? clamp((sample.cloudCover - 35) * 1.25) : 35
  const factors = [
    { name: 'visibility', raw: visibilityRisk, weight: .55, label: Number.isFinite(visibilityM) ? `${Math.round(visibilityM)} m visibility` : 'visibility unavailable' },
    { name: 'humidity', raw: humidityRisk, weight: .18, label: Number.isFinite(sample.humidityPercent) ? `${sample.humidityPercent}% humidity` : 'humidity unavailable' },
    { name: 'temperature', raw: temperatureRisk, weight: .08, label: Number.isFinite(sample.temperatureC) ? `${sample.temperatureC}°C temperature` : 'temperature unavailable' },
    { name: 'wind', raw: windRisk, weight: .10, label: Number.isFinite(sample.windSpeedKmh) ? `${sample.windSpeedKmh} km/h wind` : 'wind unavailable' },
    { name: 'cloud cover', raw: cloudRisk, weight: .09, label: Number.isFinite(sample.cloudCover) ? `${sample.cloudCover}% cloud cover` : 'cloud cover unavailable' },
  ].map(factor => ({ ...factor, contribution: Math.round(factor.raw * factor.weight * 10) / 10 })).sort((a, b) => b.contribution - a.contribution)
  const score = Math.round(factors.reduce((total, factor) => total + factor.contribution, 0))
  const riskLevel = classifyRisk(score)
  const explanation = `Estimated ${riskLevel.toLowerCase()} fog risk (${score}/100), driven mainly by ${factors.slice(0, 2).map(item => item.label).join(' and ')}. Visibility contributes 55%; humidity 18%, wind 10%, cloud cover 9%, and temperature 8%. This transparent heuristic is not an official safety standard.`
  return { score, riskLevel, explanation, factors: factors.map(({ name, contribution, label }) => ({ name, contribution, label })) }
}
