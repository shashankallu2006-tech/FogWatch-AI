export function formatComparison(data) {
  const sourceRoutes = data.routes || [data.fastestRoute, data.safestRoute || data.lowerExposureRoute].filter(Boolean)
  const fastestId = (data.fastestRoute || sourceRoutes[0])?.id
  const safest = data.safestRoute || data.lowerExposureRoute || sourceRoutes.find(route => route.id === data.recommendation?.routeId) || sourceRoutes[0]
  const safestId = safest?.id
  return sourceRoutes.map(route => {
    const samples = (route.samples || []).map((sample, index) => ({
      ...sample,
      place: `Checkpoint ${sample.distanceKm ?? index * 5} km`,
      lat: sample.latitude ?? sample.lat,
      lng: sample.longitude ?? sample.lng,
      vis: sample.visibilityM == null ? null : sample.visibilityM / 1000,
      humidity: sample.humidityPercent,
      temp: sample.temperatureC,
      wind: sample.windSpeedKmh,
      riskScore: sample.risk?.score ?? sample.riskScore ?? null,
      riskLevel: sample.risk?.riskLevel ?? sample.riskLevel ?? 'Unknown',
      riskExplanation: sample.risk?.explanation ?? sample.explanation ?? '',
    }))
    const validVis = samples.map(sample => sample.vis).filter(Number.isFinite)
    const averageVisibility = route.averageVisibilityM == null ? validVis.length ? validVis.reduce((sum, value) => sum + value, 0) / validVis.length : null : route.averageVisibilityM / 1000
    const worstVisibility = route.worstVisibilityM == null ? validVis.length ? Math.min(...validVis) : null : route.worstVisibilityM / 1000
    const averageRisk = route.averageRiskScore ?? (samples.length ? Math.round(samples.reduce((sum, sample) => sum + (sample.riskScore ?? 0), 0) / samples.length) : null)
    const safeScore = averageRisk == null ? null : 100 - averageRisk
    const dangerPoints = route.dangerPoints ?? samples.filter(sample => sample.riskScore >= 51).length
    const durationMinutes = route.durationMinutes ?? Math.round((route.durationSeconds || 0) / 60)
    const distanceKm = route.distanceKm ?? Math.round((route.distanceMeters || 0) / 1000)
    const isFastest = route.id === fastestId
    const isSafest = route.id === safestId
    return {
      ...route,
      name: route.name || (isFastest ? 'Fastest route' : isSafest ? 'Lower fog exposure' : `Alternative ${sourceRoutes.indexOf(route) + 1}`),
      color: isFastest ? '#3d83f6' : isSafest ? '#20a77a' : ['#8b6ce0', '#d79238'][sourceRoutes.indexOf(route) % 2],
      distance: `${distanceKm} km`,
      duration: `${Math.floor(durationMinutes / 60)}h ${String(durationMinutes % 60).padStart(2, '0')}m`,
      durationMinutes,
      distanceKm,
      average: averageVisibility == null ? '—' : averageVisibility.toFixed(1),
      averageVisibility,
      worst: worstVisibility == null ? '—' : worstVisibility.toFixed(1),
      worstVisibility,
      safe: safeScore,
      exposure: samples.length ? Math.round(dangerPoints / samples.length * 100) : 0,
      dangerPoints,
      samples,
      points: route.geometry?.coordinates?.map(([longitude, latitude]) => [latitude, longitude]) || route.points || [],
      eta: new Date(Date.now() + durationMinutes * 60_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      isFastest,
      isSafest,
    }
  })
}
