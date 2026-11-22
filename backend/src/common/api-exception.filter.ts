import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common'

interface JsonResponse { status(code: number): { json(body: { statusCode: number; message: string }): void } }

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const statusCode = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR
    const response = exception instanceof HttpException ? exception.getResponse() : null
    const validationMessage = statusCode === HttpStatus.BAD_REQUEST && typeof response === 'object' && response !== null && 'message' in response && Array.isArray(response.message)
      ? response.message.find((value): value is string => typeof value === 'string')
      : undefined
    const allowedMessages = [
      'Database connection is not configured', 'Database connection is unavailable',
      'Product not found', 'Product ID or slug already exists', 'Product changed; reload before saving',
      'Import requires stable product ID and slug', 'Product ID, slug or SKU already exists',
      'SKU index conflict; check SKU values or legacy empty-key records', 'Product ID already exists', 'Product slug already exists',
      'Invalid product identifier', 'Required product text is missing', 'Invalid product type',
      'Duplicate or invalid option ID', 'Invalid purchase option', 'SKU is required for new options',
      'Duplicate option label or SKU', 'Select one enabled default option',
      'Invalid or duplicate scent note', 'Invalid product gallery', 'Invalid recommendation tags',
      'Invalid display settings', 'Product is incomplete for publication',
      'Only archived products can be restored', 'Only published products can be unpublished',
      'Only drafts can be published', 'Product is already archived',
    ]
    const message = validationMessage || (exception instanceof HttpException && allowedMessages.includes(exception.message)
      ? exception.message
      : statusCode === HttpStatus.NOT_FOUND ? 'Route not found'
      : statusCode === HttpStatus.BAD_REQUEST ? 'Invalid request'
      : statusCode >= 500 ? 'Internal server error'
      : 'Request failed')
    host.switchToHttp().getResponse<JsonResponse>().status(statusCode).json({ statusCode, message })
  }
}
