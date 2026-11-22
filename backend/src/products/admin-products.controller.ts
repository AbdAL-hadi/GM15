import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common'
import { CreateProductDto, ImportProductDto, ProductQueryDto, TransitionDto, UpdateProductDto } from './product.dto'
import { ProductsService } from './products.service'

@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}
  @Get() list(@Query() query: ProductQueryDto) { return this.products.list(query, false) }
  @Post('import') importOne(@Body() body: ImportProductDto) { return this.products.importOne(body) }
  @Get(':id') get(@Param('id') id: string) { return this.products.get(id, false) }
  @Post() create(@Body() body: CreateProductDto) { return this.products.create(body) }
  @Patch(':id') patch(@Param('id') id: string, @Body() body: UpdateProductDto) { return this.products.patch(id, body.revision, body) }
  @Post(':id/publish') publish(@Param('id') id: string, @Body() body: TransitionDto) { return this.products.transition(id, body.revision, 'publish') }
  @Post(':id/unpublish') unpublish(@Param('id') id: string, @Body() body: TransitionDto) { return this.products.transition(id, body.revision, 'unpublish') }
  @Post(':id/archive') archive(@Param('id') id: string, @Body() body: TransitionDto) { return this.products.transition(id, body.revision, 'archive') }
  @Post(':id/restore') restore(@Param('id') id: string, @Body() body: TransitionDto) { return this.products.transition(id, body.revision, 'restore') }
}
