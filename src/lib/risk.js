export function riskColor(visibility) { return !Number.isFinite(visibility) ? '#8a9aab' : visibility < 1 ? '#e55353' : visibility < 5 ? '#f08b45' : visibility < 10 ? '#e4b544' : '#25a47a' }
export function riskLabel(score) { return score >= 76 ? 'Extreme' : score >= 51 ? 'High' : score >= 26 ? 'Moderate' : 'Low' }
export function classifyRisk(score) { return riskLabel(score) }
