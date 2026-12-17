import serverless from 'serverless-http'

let ready

async function init() {
  if (process.env.SECRET_ID) {
    const { SecretsManagerClient, GetSecretValueCommand } = await import('@aws-sdk/client-secrets-manager')
    const { SecretString } = await new SecretsManagerClient({}).send(new GetSecretValueCommand({ SecretId: process.env.SECRET_ID }))
    Object.assign(process.env, JSON.parse(SecretString))
  }
  const { default: app } = await import('./index.js')
  return serverless(app)
}

export const handler = async (event, context) => {
  ready ??= init().catch(error => { ready = undefined; throw error })
  return (await ready)(event, context)
}