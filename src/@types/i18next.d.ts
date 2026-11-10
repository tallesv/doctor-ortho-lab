import 'i18next'
import { defaultNS, resources } from '@/locales'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS
    resources: (typeof resources)['pt-BR']
  }
}
