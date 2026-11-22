import { createApp } from './bootstrap'
import { loadEnv } from './config/env'

async function main(): Promise<void> {
  const config = loadEnv()
  const app = await createApp(config)
  await app.listen(config.port, config.nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1')
  console.log(`THETIA API listening on port ${config.port}`)
}

void main().catch(() => {
  console.error('THETIA API failed to start; check local configuration and dependencies.')
  process.exitCode = 1
})
