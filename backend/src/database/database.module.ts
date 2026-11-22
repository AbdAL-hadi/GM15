import { DynamicModule, Module } from '@nestjs/common'
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose'
import type { Connection } from 'mongoose'
import { DatabaseReadinessService } from './database-readiness.service'
import { MONGO_CONNECTION } from './database.tokens'

@Module({})
export class DatabaseModule {
  static register(uri: string | null): DynamicModule {
    const imports = uri ? [MongooseModule.forRoot(uri, {
      lazyConnection: true,
      retryAttempts: 0,
      serverSelectionTimeoutMS: 1500,
      connectTimeoutMS: 1500,
      bufferCommands: false,
      autoIndex: false,
      onConnectionCreate: (connection: Connection) => { connection.on('error', () => { /* readiness reports a generic status */ }) },
    })] : []
    const provider = uri
      ? { provide: MONGO_CONNECTION, useExisting: getConnectionToken() }
      : { provide: MONGO_CONNECTION, useValue: null }
    return { module: DatabaseModule, imports, providers: [provider, DatabaseReadinessService], exports: [DatabaseReadinessService, MONGO_CONNECTION] }
  }
}
