/** Campo travado depois de um lookup por CPF (ver CenterPatientForm). */
export type FieldLock = (path: string) => boolean

export const LOCKED_FIELD = 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
