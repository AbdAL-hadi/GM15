import { input, password } from '@inquirer/prompts'
import { connect, disconnect } from 'mongoose'
import { loadEnv } from '../config/env'
import { validEmail } from '../auth/admin-user.schema'
import { createAdminAccount } from '../auth/create-admin-account'

async function main(): Promise<void> {
  if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal')
  const config = loadEnv()
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not configured')
  const name = (await input({ message: 'Admin name:', validate: value => value.trim().length >= 2 && value.trim().length <= 120 || 'Enter a name from 2 to 120 characters' })).trim()
  const email = (await input({ message: 'Admin email:', validate: value => validEmail(value.trim()) || 'Enter a valid email address' })).trim()
  const passphrase = await password({ message: 'Password (12 characters minimum):', mask: '*', validate: value => value.length >= 12 && value.length <= 1024 || 'Use 12 to 1024 characters' })
  const confirmation = await password({ message: 'Confirm password:', mask: '*', validate: value => value === passphrase || 'Passwords do not match' })
  if (confirmation !== passphrase) throw new Error('Passwords do not match')
  try {
    const connection = await connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000, autoIndex: false })
    await createAdminAccount(connection.connection, { name, email, password: passphrase })
    console.log('Admin account created.')
  } catch (error) {
    if (error instanceof Error && error.message === 'An admin with this email already exists') throw error
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) throw new Error('An admin with this email already exists')
    throw new Error('Could not create the admin account; check the connection and permissions')
  } finally { await disconnect() }
}

void main().catch(error => { console.error(error instanceof Error ? error.message : 'Could not create admin account'); process.exitCode = 1 })
