import ptBRCommon from './pt-BR/common.json'
import ptBRAuth from './pt-BR/auth.json'
import ptBRServiceOrders from './pt-BR/serviceOrders.json'
import ptBRBranches from './pt-BR/branches.json'
import ptBRCredits from './pt-BR/credits.json'
import ptBROrthodontists from './pt-BR/orthodontists.json'
import ptBRAdmin from './pt-BR/admin.json'
import ptBRPatients from './pt-BR/patients.json'
import enCommon from './en/common.json'
import enAuth from './en/auth.json'
import enServiceOrders from './en/serviceOrders.json'
import enBranches from './en/branches.json'
import enCredits from './en/credits.json'
import enOrthodontists from './en/orthodontists.json'
import enAdmin from './en/admin.json'
import enPatients from './en/patients.json'
import esCommon from './es/common.json'
import esAuth from './es/auth.json'
import esServiceOrders from './es/serviceOrders.json'
import esBranches from './es/branches.json'
import esCredits from './es/credits.json'
import esOrthodontists from './es/orthodontists.json'
import esAdmin from './es/admin.json'
import esPatients from './es/patients.json'

export const supportedLanguages = ['pt-BR', 'en', 'es'] as const

export type Language = (typeof supportedLanguages)[number]

export const defaultLanguage: Language = 'pt-BR'

export const defaultNS = 'common'

// pt-BR is the source of truth: its shape types every `t()` key, and the
// other languages must mirror it (enforced by locales.test.ts).
export const resources = {
  'pt-BR': { common: ptBRCommon, auth: ptBRAuth, serviceOrders: ptBRServiceOrders, branches: ptBRBranches, credits: ptBRCredits, orthodontists: ptBROrthodontists, admin: ptBRAdmin, patients: ptBRPatients },
  en: { common: enCommon, auth: enAuth, serviceOrders: enServiceOrders, branches: enBranches, credits: enCredits, orthodontists: enOrthodontists, admin: enAdmin, patients: enPatients },
  es: { common: esCommon, auth: esAuth, serviceOrders: esServiceOrders, branches: esBranches, credits: esCredits, orthodontists: esOrthodontists, admin: esAdmin, patients: esPatients },
} as const
