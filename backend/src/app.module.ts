import { DynamicModule, Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { APP_CONFIG, type AppConfig } from './config/env'
import { DatabaseModule } from './database/database.module'
import { HealthController } from './health/health.controller'
import { AuthController } from './auth/auth.controller'
import { AuthGuard } from './auth/auth.guard'
import { AuthService } from './auth/auth.service'
import { ProductsService } from './products/products.service'
import { AdminProductsController } from './products/admin-products.controller'
import { PublicProductsController } from './products/public-products.controller'

@Module({})
export class AppModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [DatabaseModule.register(config.mongodbUri)],
      providers: [{ provide: APP_CONFIG, useValue: config }, AuthService, ProductsService, { provide: APP_GUARD, useClass: AuthGuard }],
      controllers: [HealthController, AuthController, AdminProductsController, PublicProductsController],
    }
  }
}
