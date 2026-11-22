export const kinds = ['perfume', 'oil', 'cream', 'package', 'hoodie'] as const
export const statuses = ['draft', 'published', 'archived'] as const
export const optionTypes = ['size', 'fit', 'pack'] as const
export const noteStages = ['top', 'heart', 'base', 'general'] as const
export const families = ['citrus', 'floral', 'sweet', 'vanilla', 'oud', 'fresh', 'spicy'] as const
export const audiences = ['women', 'men', 'unisex'] as const
export const times = ['day', 'night'] as const
export const shapes = ['tall', 'squat', 'roll'] as const

export type Kind = typeof kinds[number]
export type Status = typeof statuses[number]
export type OptionType = typeof optionTypes[number]
export type NoteStage = typeof noteStages[number]
export type Family = typeof families[number]
export type Audience = typeof audiences[number]
export type Time = typeof times[number]
export type Shape = typeof shapes[number]

export interface PurchaseOption {
  id: string
  sku: string
  type: OptionType
  label: string
  priceMinor: number
  compareAtMinor: number | null
  enabled: boolean
  default: boolean
  demo: boolean
  order: number
}
export interface ScentNote { id: string; ar: string; en: string; stage: NoteStage; order: number }
export interface ProductPhoto { id: string; url: string; altAr: string; altEn: string; primary: boolean; order: number }
export interface RecommendationTags { families: Family[]; for: Audience[]; strength: 1 | 2 | 3 | null; time: Time[] }
export interface DisplaySettings { shape: Shape | null; liquid: string | null; latin: string | null; legacyWasMinor: number | null }
export interface ProductRecord {
  /** Internal normalized keys for the global unique SKU index; never exposed by the API. */
  skuKeys?: string[]
  id: string
  slug: string
  nameAr: string
  nameEn: string
  descriptionAr: string
  descriptionEn: string
  taglineAr: string | null
  taglineEn: string | null
  storyAr: string | null
  storyEn: string | null
  kind: Kind
  status: Status
  options: PurchaseOption[]
  scentNotes: ScentNote[]
  gallery: ProductPhoto[]
  recommendation: RecommendationTags
  display: DisplaySettings
  currency: 'ILS'
  revision: number
  createdAt: Date
  updatedAt: Date
}
