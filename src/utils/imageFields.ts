import type { ParseKeys } from 'i18next'

export type ImageField = 'image1' | 'image2' | 'image3'

export const IMAGE_FIELDS: { field: ImageField; labelKey: ParseKeys; optional: boolean }[] = [
  { field: 'image1', labelKey: 'imageFields.image1', optional: false },
  { field: 'image2', labelKey: 'imageFields.image2', optional: false },
  { field: 'image3', labelKey: 'imageFields.image3', optional: true },
]
