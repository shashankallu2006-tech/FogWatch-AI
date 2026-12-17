import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb'
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns'
import { fetchWeather } from './services.js'
import { telanganaLocations } from './telangana-locations.js'
import { indiaLocations } from './india-locations.js'

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const sns = new SNSClient({})

export const handler = async () => {
  const districts = await fetchWeather(telanganaLocations, telanganaLocations.map(() => new Date().toISOString()))
  const indiaPoints = indiaLocations.map(({ state, location, latitude, longitude }) => ({ state, location, district: state, latitude, longitude }))
  const indiaForecasts = await fetchWeather(indiaPoints, indiaPoints.map(() => new Date().toISOString()))
  const generatedAt = new Date().toISOString()
  const report = { districts, generatedAt, dataMode: 'live', dataSources: ['Open-Meteo forecast grid'] }
  const indiaReport = { districts: indiaForecasts, generatedAt, dataMode: 'live', dataSources: ['Open-Meteo forecast grid'], coverage: 'State and union territory capital areas' }
  await db.send(new PutCommand({ TableName: process.env.WEATHER_TABLE, Item: { reportId: 'telangana-latest', updatedAt: generatedAt, report } }))
  await db.send(new PutCommand({ TableName: process.env.WEATHER_TABLE, Item: { reportId: 'india-latest', updatedAt: generatedAt, report: indiaReport } }))
  const threshold = Number(process.env.ALERT_VISIBILITY_METERS || 1000)
  const lowVisibility = [...indiaForecasts, ...districts].filter(point => Number.isFinite(point.visibilityM) && point.visibilityM < threshold)
  if (lowVisibility.length && process.env.SNS_TOPIC_ARN) {
    const detail = lowVisibility.map(point => `${point.district}: ${point.visibilityM} m`).join('\n')
    await sns.send(new PublishCommand({ TopicArn: process.env.SNS_TOPIC_ARN, Subject: 'FogWatch low visibility forecast', Message: `Forecast update ${generatedAt}. Visibility below ${threshold} m at:\n${detail}\n\nModel forecast at district headquarters; check local conditions.` }))
  }
  return { updatedTelangana: districts.length, updatedIndiaStatesAndUTs: indiaForecasts.length, alertLocations: lowVisibility.map(point => point.location || point.district), generatedAt }
}
