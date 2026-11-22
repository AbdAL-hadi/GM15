import { Controller, Get, Param, Query } from '@nestjs/common'
import { Public } from '../auth/public.decorator'
import { PublicProductQueryDto } from './product.dto'
import { ProductsService } from './products.service'

@Public()
@Controller('products')
export class PublicProductsController {
  constructor(private readonly products: ProductsService) {}
  @Get() list(@Query() query: PublicProductQueryDto) { return this.products.list(query, true) }
  @Get(':slug') get(@Param('slug') slug: string) { return this.products.get(slug, true) }
}
