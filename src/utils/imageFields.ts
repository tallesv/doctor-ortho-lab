export type ImageField = 'image1' | 'image2' | 'image3'

export const IMAGE_FIELDS: { field: ImageField; label: string; optional: boolean }[] = [
  { field: 'image1', label: 'Imagem Panorâmica', optional: false },
  { field: 'image2', label: 'Fotografias Faciais', optional: false },
  { field: 'image3', label: 'Fotografias Intraorais', optional: true },
]
