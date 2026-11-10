import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { useCreateBranchServiceOrder } from '@/shared/api/RealServiceOrders'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { useUpdateUserCreditMutation } from '@/shared/api/Users/useUpdateUserCreditMutation'
import { usePatientsQuery } from '@/shared/api/Patients/usePatientsQuery'
import { useCreatePatientMutation } from '@/shared/api/Patients/useCreatePatientMutation'
import { useFileUpload } from '@/hooks/useFileUpload'
import { ApiError } from '@/client/api'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import SearchSelect from '@/components/Form/SearchSelect'
import FileUpload from '@/components/Form/FileUpload'
import { IMAGE_FIELDS } from '@/utils/imageFields'
import type { RealUser, RealPatient } from '@/@types'

// Same full-name validation as doctor-ortho's own patient-creation form.
const FULL_NAME_PATTERN = /^[A-Za-zÀ-ÖØ-öø-ÿ]+\s+[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/

const newServiceOrderSchema = z
  .object({
    // `fatal: false` on this and the three file-scan checks below is
    // required, not stylistic: `.superRefine()` (added by this task, for
    // the new-patient-mode checks) is skipped entirely by Zod whenever any
    // sibling field fails with a `fatal: true` issue (the default for
    // `z.custom`/`z.instanceof`) — the object's parse status becomes
    // "aborted" rather than merely "dirty", and Zod only runs
    // `superRefine` on a "dirty"-or-better result. Since every validation
    // test in this file submits without the three required file scans
    // attached, that fatal abort silently swallowed every
    // patient/patientName/age/patientGender message from `superRefine`
    // before this fix.
    orthodontist: z.custom<RealUser>((val) => val !== null && val !== undefined, {
      message: 'new.validation.selectOrthodontist',
      fatal: false,
    }),
    patientMode: z.enum(['existing', 'new']),
    patient: z.custom<RealPatient>().optional(),
    patientName: z.string().trim().optional(),
    // Wrapped in `z.preprocess` for the same reason as the `fatal: false`
    // fields above: an untouched number input's `valueAsNumber` reads as
    // `NaN` (not `undefined`), and Zod's own type check on `NaN` returns a
    // hard "aborted" parse status for the whole object — unconditionally,
    // regardless of any `fatal` flag — which would again skip
    // `.superRefine()` below entirely. Normalizing `NaN` to `undefined`
    // first lets `.optional()` accept it so `.superRefine()` still runs and
    // can report its own "Informe a idade do paciente." message for the
    // new-patient-mode case.
    age: z.preprocess(
      (val) => (typeof val === 'number' && Number.isNaN(val) ? undefined : val),
      z
        .number({ invalid_type_error: 'new.validation.ageRequired' })
        .int('new.validation.ageInteger')
        .min(0, 'new.validation.ageRange')
        .max(129, 'new.validation.ageRange')
        .optional(),
    ),
    // Same fix as `age`: an unchecked radio group registered via RHF
    // reports its value as `null`, not `undefined`, which would otherwise
    // hard-abort the parse the same way.
    patientGender: z.preprocess(
      (val) => (val === null ? undefined : val),
      z.enum(['Masculino', 'Feminino']).optional(),
    ),
    number: z.string().min(1, 'new.validation.numberRequired'),
    planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
    upperArchScan: z.instanceof(File, {
      message: 'new.validation.upperArch',
      fatal: false,
    }),
    lowerArchScan: z.instanceof(File, {
      message: 'new.validation.lowerArch',
      fatal: false,
    }),
    cephalometric: z.instanceof(File, {
      message: 'new.validation.cephalometric',
      fatal: false,
    }),
    image1: z.instanceof(File, {
      message: 'new.validation.image1',
      fatal: false,
    }),
    image2: z.instanceof(File, {
      message: 'new.validation.image2',
      fatal: false,
    }),
    image3: z.instanceof(File).optional(),
  })
  .superRefine((values, ctx) => {
    if (values.patientMode === 'existing') {
      if (!values.patient) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['patient'],
          message: 'new.validation.selectPatient',
        })
      }
      return
    }

    if (!values.patientName || values.patientName.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientName'],
        message: 'new.validation.patientNameRequired',
      })
    } else if (!FULL_NAME_PATTERN.test(values.patientName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientName'],
        message: 'new.validation.patientNameFull',
      })
    }
    if (values.age === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['age'],
        message: 'new.validation.ageRequired',
      })
    }
    if (!values.patientGender) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientGender'],
        message: 'new.validation.genderRequired',
      })
    }
  })

// Zod messages are `serviceOrders` keys, translated at render so on-screen errors follow language changes.
type NewServiceOrderFormValues = z.infer<typeof newServiceOrderSchema>

export default function NewServiceOrderPage() {
  const { t } = useTranslation('serviceOrders')
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const branchId = searchParams.get('branchId') ?? ''

  const { data: branches, isError: isBranchesError } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )
  const branch = branches?.find((b) => b.id === branchId)

  const {
    data: userCredit,
    isLoading: isLoadingCredit,
    isError: isCreditError,
  } = useUserCreditQuery(user?.uid)
  const updateUserCredit = useUpdateUserCreditMutation()

  const creditAmount = userCredit?.creditAmount ?? 0
  const hasCredits = creditAmount > 0

  const {
    data: orthodontists,
    isLoading: isLoadingOrthodontists,
    isError: isOrthodontistsError,
  } = useOrthodontistsQuery()

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic', patientMode: 'existing' },
  })

  // eslint-disable-next-line react-hooks/incompatible-library -- React Compiler can't verify this watch()'s result is used safely once it flows into `usePatientsQuery` below — this is the one `watch()` call in this file that feeds a hook argument.
  const watchedOrthodontist = watch('orthodontist')

  const {
    data: patients,
    isLoading: isLoadingPatients,
    isError: isPatientsError,
  } = usePatientsQuery(watchedOrthodontist?.firebaseId)

  useEffect(() => {
    setValue('patient', undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the orthodontist identity should trigger this, not setValue's identity
  }, [watchedOrthodontist])

  const upperArchUpload = useFileUpload()
  const lowerArchUpload = useFileUpload()
  const teleRxUpload = useFileUpload()
  const image1Upload = useFileUpload()
  const image2Upload = useFileUpload()
  const image3Upload = useFileUpload()
  const createPatient = useCreatePatientMutation()
  const { mutate, isPending: isCreating, error: createError } = useCreateBranchServiceOrder()
  const [uploadError, setUploadError] = useState(false)
  const [patientError, setPatientError] = useState(false)
  const [creditError, setCreditError] = useState(false)
  // Caches the last successfully-created new patient, keyed by the inputs
  // that produced it. If the OS-creation or file-upload step fails after a
  // new patient was already created and the user presses "Enviar" again
  // with the same name/age/gender/orthodontist, we reuse that patient
  // instead of POSTing a duplicate. Only inputs that actually changed since
  // the last successful creation trigger a new POST.
  const createdPatientRef = useRef<{
    firebaseId: string
    name: string
    age: number
    gender: string
    patient: RealPatient
  } | null>(null)

  const orthodontistNotFound =
    createError instanceof ApiError && [404, 422].includes(createError.status)

  const isSubmitting =
    isCreating ||
    updateUserCredit.isPending ||
    createPatient.isPending ||
    upperArchUpload.isPending ||
    lowerArchUpload.isPending ||
    teleRxUpload.isPending ||
    image1Upload.isPending ||
    image2Upload.isPending ||
    image3Upload.isPending
  const canSubmit =
    hasCredits &&
    !isBranchesError &&
    !isOrthodontistsError &&
    !isLoadingOrthodontists &&
    !isCreditError &&
    !isLoadingCredit

  const watchedPatientMode = watch('patientMode')

  function handleTogglePatientMode() {
    if (watchedPatientMode === 'existing') {
      setValue('patient', undefined)
      setValue('patientMode', 'new')
    } else {
      setValue('patientName', undefined)
      setValue('age', undefined)
      setValue('patientGender', undefined)
      setValue('patientMode', 'existing')
    }
  }

  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)
    setPatientError(false)
    setCreditError(false)

    try {
      await updateUserCredit.mutateAsync({
        firebaseId: user!.uid,
        creditAmount: creditAmount - 1,
      })
    } catch {
      setCreditError(true)
      return
    }

    let patientId: string
    let resolvedPatientName: string
    let resolvedAge: number

    if (values.patientMode === 'existing') {
      patientId = values.patient!.id
      resolvedPatientName = values.patient!.name
      resolvedAge = values.patient!.age
    } else {
      const cached = createdPatientRef.current
      const cacheHit =
        cached !== null &&
        cached.firebaseId === values.orthodontist.firebaseId &&
        cached.name === values.patientName &&
        cached.age === values.age &&
        cached.gender === values.patientGender

      try {
        let patient: RealPatient
        if (cacheHit) {
          patient = cached.patient
        } else {
          patient = await createPatient.mutateAsync({
            firebaseId: values.orthodontist.firebaseId,
            name: values.patientName!,
            age: values.age!,
            gender: values.patientGender!,
          })
          createdPatientRef.current = {
            firebaseId: values.orthodontist.firebaseId,
            name: values.patientName!,
            age: values.age!,
            gender: values.patientGender!,
            patient,
          }
        }
        patientId = patient.id
        resolvedPatientName = patient.name
        resolvedAge = patient.age
      } catch {
        setPatientError(true)
        return
      }
    }

    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
    let image1: string
    let image2: string
    let image3: string | undefined
    try {
      ;[upperArchScan, lowerArchScan, cephalometric, image1, image2, image3] = await Promise.all([
        upperArchUpload.mutateAsync({
          file: values.upperArchScan,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.upperArchScan.name}`,
        }),
        lowerArchUpload.mutateAsync({
          file: values.lowerArchScan,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.lowerArchScan.name}`,
        }),
        teleRxUpload.mutateAsync({
          file: values.cephalometric,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.cephalometric.name}`,
        }),
        image1Upload.mutateAsync({
          file: values.image1,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.image1.name}`,
        }),
        image2Upload.mutateAsync({
          file: values.image2,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.image2.name}`,
        }),
        values.image3
          ? image3Upload.mutateAsync({
              file: values.image3,
              path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.image3.name}`,
            })
          : Promise.resolve(undefined),
      ])
    } catch {
      setUploadError(true)
      return
    }

    mutate(
      {
        branchId,
        orthodontistFirebaseId: values.orthodontist.firebaseId,
        orderNumber: values.number,
        patientId,
        patientName: resolvedPatientName,
        age: resolvedAge,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
        image1,
        image2,
        image3,
      },
      {
        onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`),
      },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('new.title')}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{branch?.name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('new.creditNote')}</p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          {t('new.section')}
        </h2>

        <Controller
          name="orthodontist"
          control={control}
          render={({ field }) => (
            <SearchSelect<RealUser>
              label={t('new.orthodontist')}
              options={orthodontists ?? []}
              isLoading={isLoadingOrthodontists}
              getOptionKey={(o) => o.id}
              getOptionLabel={(o) => `${o.name} (${o.email})`}
              getOptionSearchText={(o) => `${o.name} ${o.email}`}
              value={field.value ?? null}
              onChange={field.onChange}
              error={
                tError(errors.orthodontist?.message) ??
                (orthodontistNotFound ? t('new.orthodontistNotFound') : undefined)
              }
            />
          )}
        />

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {t('new.patient')}
            </span>
            <button
              type="button"
              onClick={handleTogglePatientMode}
              className="cursor-pointer text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {watchedPatientMode === 'existing'
                ? t('new.addPatient')
                : t('new.selectExistingPatient')}
            </button>
          </div>

          {watchedPatientMode === 'existing' ? (
            <Controller
              name="patient"
              control={control}
              render={({ field }) => (
                <SearchSelect<RealPatient>
                  label={t('new.patient')}
                  options={patients ?? []}
                  isLoading={isLoadingPatients}
                  disabled={!watchedOrthodontist}
                  placeholder={!watchedOrthodontist ? t('new.selectOrthodontistFirst') : undefined}
                  getOptionKey={(p) => p.id}
                  getOptionLabel={(p) => t('new.patientOption', { name: p.name, age: p.age })}
                  getOptionSearchText={(p) => p.name}
                  value={field.value ?? null}
                  onChange={field.onChange}
                  error={tError(errors.patient?.message)}
                />
              )}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={t('new.patientName')}
                  {...register('patientName')}
                  error={tError(errors.patientName?.message)}
                />
                <Input
                  label={t('new.patientAge')}
                  type="number"
                  min={0}
                  max={129}
                  {...register('age', { valueAsNumber: true })}
                  error={tError(errors.age?.message)}
                />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t('new.sex')}
                </legend>
                <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Masculino" {...register('patientGender')} />
                    {t('gender.male')}
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Feminino" {...register('patientGender')} />
                    {t('gender.female')}
                  </label>
                </div>
                {errors.patientGender?.message && (
                  <p className="text-xs text-red-500">{tError(errors.patientGender.message)}</p>
                )}
              </fieldset>
            </div>
          )}

          {watchedPatientMode === 'existing' && isPatientsError && (
            <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.patientsLoad')}</p>
          )}
        </div>

        <Input
          label={t('new.orderNumber')}
          {...register('number')}
          error={tError(errors.number?.message)}
        />

        {/* Deliberately NOT registered with React Hook Form / Zod: only "Permanente"
            is selectable today, so `dentition` is hardcoded in onSubmit. When "Mixed"
            and "Deciduous" ship, register this field with RHF and add it to the Zod
            schema instead of hardcoding the value in the submit payload. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('new.dentition')}
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" name="dentition" value="permanente" defaultChecked />
              {t('dentition.permanent')}
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="mista" disabled />
              {t('dentition.mixed')} <span className="text-xs">{t('new.comingSoon')}</span>
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="decidua" disabled />
              {t('dentition.deciduous')} <span className="text-xs">{t('new.comingSoon')}</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('new.opinionLegend')}
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
              {t('new.opinionHint')}
            </span>
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" value="orthodontic" {...register('planningOpinion')} />
              {t('opinion.orthodontic')}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortho_surgical" {...register('planningOpinion')} />
              {t('opinion.ortho_surgical')}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orthopedic" {...register('planningOpinion')} />
              {t('opinion.orthopedic')}
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Controller
            name="upperArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label={t('new.upperArchScan')}
                value={field.value ?? null}
                onChange={field.onChange}
                error={tError(errors.upperArchScan?.message)}
              />
            )}
          />
          <Controller
            name="lowerArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label={t('new.lowerArchScan')}
                value={field.value ?? null}
                onChange={field.onChange}
                error={tError(errors.lowerArchScan?.message)}
              />
            )}
          />
          <Controller
            name="cephalometric"
            control={control}
            render={({ field }) => (
              <FileUpload
                label={t('new.cephalometric')}
                value={field.value ?? null}
                onChange={field.onChange}
                error={tError(errors.cephalometric?.message)}
              />
            )}
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('new.additionalImages')}
          </legend>
          <div className="grid gap-4 sm:grid-cols-3">
            {IMAGE_FIELDS.map(({ field, labelKey, optional }) => (
              <Controller
                key={field}
                name={field}
                control={control}
                render={({ field: rhfField }) => (
                  <FileUpload
                    label={
                      optional
                        ? t('new.optional', {
                            label: t(labelKey, { ns: 'common' }),
                          })
                        : t(labelKey, { ns: 'common' })
                    }
                    value={rhfField.value ?? null}
                    onChange={rhfField.onChange}
                    accept="image/*"
                    error={tError(errors[field]?.message)}
                  />
                )}
              />
            ))}
          </div>
        </fieldset>

        {isBranchesError && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.branchLoad')}</p>
        )}
        {isOrthodontistsError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {t('new.errors.orthodontistsLoad')}
          </p>
        )}
        {isCreditError && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.creditLoad')}</p>
        )}
        {/* Only claim "no credits" once the credit balance has actually
            resolved — it's undefined on first render, which would otherwise
            show a false zero-balance error during the loading window. */}
        {!isCreditError && !isLoadingCredit && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.noCredits')}</p>
        )}
        {creditError && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.creditUse')}</p>
        )}
        {patientError && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.patientCreate')}</p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">{t('new.errors.upload')}</p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!canSubmit} isLoading={isSubmitting}>
            {isSubmitting ? t('new.submitting') : t('new.submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
