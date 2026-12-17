export function fogScore({ visibility, humidity, wind, temperature }) {
  const visibilityRisk = visibility < .5 ? 100 : visibility < 1 ? 88 : visibility < 5 ? 65 : visibility < 10 ? 35 : 10
  const humidityRisk = Math.max(0, (humidity - 55) * 1.15)
  const windRisk = Math.max(0, 25 - wind) * .8
  const tempRisk = temperature <= 22 ? 12 : temperature <= 26 ? 6 : 0
  return Math.min(100, Math.round(visibilityRisk * .65 + humidityRisk * .2 + windRisk * .1 + tempRisk * .05))
}
export function riskColor(visibility) { return !Number.isFinite(visibility) ? '#8a9aab' : visibility < 1 ? '#e55353' : visibility < 5 ? '#f08b45' : visibility < 10 ? '#e4b544' : '#25a47a' }
export function riskLabel(score) { return score >= 80 ? 'Critical' : score >= 60 ? 'High' : score >= 35 ? 'Moderate' : 'Low' }
