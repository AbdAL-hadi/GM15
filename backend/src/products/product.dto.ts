import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator'
import { audiences, families, kinds, noteStages, optionTypes, shapes, statuses, times, type Kind, type Status } from './product.types'

const whenSent = (_object: object, value: unknown) => value !== undefined
const whenNotNull = (_object: object, value: unknown) => value !== undefined && value !== null

export class OptionDto {
  @IsDefined() @IsString() @MaxLength(512) id!: string
  @IsDefined() @IsString() @MaxLength(80) sku!: string
  @IsDefined() @IsIn(optionTypes) type!: typeof optionTypes[number]
  @IsDefined() @IsString() @MaxLength(120) label!: string
  @IsDefined() @IsInt() @Min(1) priceMinor!: number
  @ValidateIf(whenNotNull) @IsInt() @Min(1) compareAtMinor?: number | null
  @IsDefined() @IsBoolean() enabled!: boolean
  @IsDefined() @IsBoolean() default!: boolean
  @IsDefined() @IsBoolean() demo!: boolean
  @ValidateIf(whenSent) @IsInt() @Min(0) order?: number
}
export class ScentNoteDto {
  @IsDefined() @IsString() @MaxLength(512) id!: string
  @IsDefined() @IsString() @MaxLength(120) ar!: string
  @IsDefined() @IsString() @MaxLength(120) en!: string
  @IsDefined() @IsIn(noteStages) stage!: typeof noteStages[number]
  @ValidateIf(whenSent) @IsInt() @Min(0) order?: number
}
export class PhotoDto {
  @IsDefined() @IsString() @MaxLength(512) id!: string
  @IsDefined() @IsString() @MaxLength(2048) url!: string
  @IsDefined() @IsString() @MaxLength(250) altAr!: string
  @IsDefined() @IsString() @MaxLength(250) altEn!: string
  @IsDefined() @IsBoolean() primary!: boolean
  @ValidateIf(whenSent) @IsInt() @Min(0) order?: number
}
export class RecommendationDto {
  @IsDefined() @IsArray() @ArrayMaxSize(7) @IsIn(families, { each: true }) families!: typeof families[number][]
  @IsDefined() @IsArray() @ArrayMaxSize(3) @IsIn(audiences, { each: true }) for!: typeof audiences[number][]
  @ValidateIf(whenNotNull) @IsIn([1, 2, 3]) strength?: 1 | 2 | 3 | null
  @IsDefined() @IsArray() @ArrayMaxSize(2) @IsIn(times, { each: true }) time!: typeof times[number][]
}
export class DisplayDto {
  @ValidateIf(whenNotNull) @IsIn(shapes) shape?: typeof shapes[number] | null
  @ValidateIf(whenNotNull) @IsString() @MaxLength(32) liquid?: string | null
  @ValidateIf(whenNotNull) @IsString() @MaxLength(120) latin?: string | null
  @ValidateIf(whenNotNull) @IsInt() @Min(0) legacyWasMinor?: number | null
}
export class ProductWriteDto {
  @ValidateIf(whenSent) @IsString() @MaxLength(160) nameAr?: string
  @ValidateIf(whenSent) @IsString() @MaxLength(160) nameEn?: string
  @ValidateIf(whenSent) @IsString() @MaxLength(10000) descriptionAr?: string
  @ValidateIf(whenSent) @IsString() @MaxLength(10000) descriptionEn?: string
  @ValidateIf(whenNotNull) @IsString() @MaxLength(500) taglineAr?: string | null
  @ValidateIf(whenNotNull) @IsString() @MaxLength(500) taglineEn?: string | null
  @ValidateIf(whenNotNull) @IsString() @MaxLength(20000) storyAr?: string | null
  @ValidateIf(whenNotNull) @IsString() @MaxLength(20000) storyEn?: string | null
  @ValidateIf(whenSent) @IsIn(kinds) kind?: Kind
  @ValidateIf(whenSent) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => OptionDto) options?: OptionDto[]
  @ValidateIf(whenSent) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => ScentNoteDto) scentNotes?: ScentNoteDto[]
  @ValidateIf(whenSent) @IsArray() @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => PhotoDto) gallery?: PhotoDto[]
  @ValidateIf(whenSent) @ValidateNested() @Type(() => RecommendationDto) recommendation?: RecommendationDto
  @ValidateIf(whenSent) @ValidateNested() @Type(() => DisplayDto) display?: DisplayDto
}
export class CreateProductDto extends ProductWriteDto {
  @ValidateIf(whenSent) @IsString() @MaxLength(512) id?: string
  @ValidateIf(whenSent) @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(160) slug?: string
}
export class ImportProductDto extends CreateProductDto {
  @IsDefined() @IsIn(statuses) status!: Status
}
export class UpdateProductDto extends ProductWriteDto {
  @IsDefined() @IsInt() @Min(1) revision!: number
}
export class TransitionDto {
  @IsDefined() @IsInt() @Min(1) revision!: number
}
export class ProductQueryDto {
  @ValidateIf(whenSent) @IsString() @MaxLength(100) search?: string
  @ValidateIf(whenSent) @IsIn(kinds) kind?: Kind
  @ValidateIf(whenSent) @IsIn(statuses) status?: Status
  @ValidateIf(whenSent) @IsIn(['newest', 'oldest', 'updated', 'nameAr', 'nameEn']) sort?: 'newest' | 'oldest' | 'updated' | 'nameAr' | 'nameEn'
  @ValidateIf(whenSent) @Type(() => Number) @IsInt() @Min(1) page?: number
  @ValidateIf(whenSent) @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number
}
export class PublicProductQueryDto {
  @ValidateIf(whenSent) @IsString() @MaxLength(100) search?: string
  @ValidateIf(whenSent) @IsIn(kinds) kind?: Kind
  @ValidateIf(whenSent) @IsIn(['newest', 'oldest', 'updated', 'nameAr', 'nameEn']) sort?: 'newest' | 'oldest' | 'updated' | 'nameAr' | 'nameEn'
  @ValidateIf(whenSent) @Type(() => Number) @IsInt() @Min(1) page?: number
  @ValidateIf(whenSent) @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number
}
