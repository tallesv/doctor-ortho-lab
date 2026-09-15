import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { useCreateBranchServiceOrder } from '@/shared/api/RealServiceOrders'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useFileUpload } from '@/hooks/useFileUpload'
import { ApiError } from '@/client/api'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import SearchSelect from '@/components/Form/SearchSelect'
import FileUpload from '@/components/Form/FileUpload'
import { IMAGE_FIELDS } from '@/utils/imageFields'
import type { RealUser } from '@/@types'

const newServiceOrderSchema = z.object({
  orthodontist: z.custom<RealUser>(
    (val) => val !== null && val !== undefined,
    'Selecione um ortodontista.',
  ),
  patientName: z.string().trim().min(1, 'Informe o nome do paciente.'),
  age: z
    .number({ invalid_type_error: 'Informe a idade do paciente.' })
    .int('A idade deve ser um número inteiro.')
    .min(0, 'A idade deve estar entre 0 e 129.')
    .max(129, 'A idade deve estar entre 0 e 129.'),
  number: z.string().min(1, 'Informe o número da ordem de serviço.'),
  planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
  upperArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco superior.' }),
  lowerArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco inferior.' }),
  cephalometric: z.instanceof(File, { message: 'Envie a telerradiografia de perfil.' }),
  image1: z.instanceof(File).optional(),
  image2: z.instanceof(File).optional(),
  image3: z.instanceof(File).optional(),
})

type NewServiceOrderFormValues = z.infer<typeof newServiceOrderSchema>

export default function NewServiceOrderPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const {
    data: branches,
    isLoading: isLoadingBranches,
    isError: isBranchesError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0

  const {
    data: orthodontists,
    isLoading: isLoadingOrthodontists,
    isError: isOrthodontistsError,
  } = useOrthodontistsQuery()

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic' },
  })
  const upperArchUpload = useFileUpload()
  const lowerArchUpload = useFileUpload()
  const teleRxUpload = useFileUpload()
  const image1Upload = useFileUpload()
  const image2Upload = useFileUpload()
  const image3Upload = useFileUpload()
  const { mutate, isPending: isCreating, error: createError } = useCreateBranchServiceOrder()
  const [uploadError, setUploadError] = useState(false)

  const orthodontistNotFound =
    createError instanceof ApiError && [404, 422].includes(createError.status)

  const isSubmitting =
    isCreating ||
    upperArchUpload.isPending ||
    lowerArchUpload.isPending ||
    teleRxUpload.isPending ||
    image1Upload.isPending ||
    image2Upload.isPending ||
    image3Upload.isPending
  const canSubmit =
    hasCredits && !isBranchesError && !isOrthodontistsError && !isLoadingOrthodontists

  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)

    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
    let image1: string | undefined
    let image2: string | undefined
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
        values.image1
          ? image1Upload.mutateAsync({
              file: values.image1,
              path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.image1.name}`,
            })
          : Promise.resolve(undefined),
        values.image2
          ? image2Upload.mutateAsync({
              file: values.image2,
              path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.image2.name}`,
            })
          : Promise.resolve(undefined),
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
        patientName: values.patientName,
        age: values.age,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
        image1,
        image2,
        image3,
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - Perfil centro de documentação
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{branch?.name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Para cada nova solicitação será consumido 1 crédito.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Nova Solicitação
        </h2>

        <Controller
          name="orthodontist"
          control={control}
          render={({ field }) => (
            <SearchSelect<RealUser>
              label="Ortodontista"
              options={orthodontists ?? []}
              isLoading={isLoadingOrthodontists}
              getOptionKey={(o) => o.id}
              getOptionLabel={(o) => `${o.name} (${o.email})`}
              getOptionSearchText={(o) => `${o.name} ${o.email}`}
              value={field.value ?? null}
              onChange={field.onChange}
              error={
                errors.orthodontist?.message ??
                (orthodontistNotFound ? 'Ortodontista não encontrado.' : undefined)
              }
            />
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome do Paciente"
            {...register('patientName')}
            error={errors.patientName?.message}
          />
          <Input
            label="Idade do Paciente"
            type="number"
            min={0}
            max={129}
            {...register('age', { valueAsNumber: true })}
            error={errors.age?.message}
          />
        </div>

        <Input
          label="Ordem de Serviço / Número / Registro"
          {...register('number')}
          error={errors.number?.message}
        />

        {/* Deliberately NOT registered with React Hook Form / Zod: only "Permanente"
            is selectable today, so `dentition` is hardcoded in onSubmit. When "Mista"
            and "Decídua" ship, register this field with RHF and add it to the Zod
            schema instead of hardcoding the value in the submit payload. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Dentição
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" name="dentition" value="permanente" defaultChecked />
              Permanente
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="mista" disabled />
              Mista <span className="text-xs">(Em Breve)</span>
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="decidua" disabled />
              Decídua <span className="text-xs">(Em Breve)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Selecione a opção de opinião de planejamento desejada
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
              (apenas pacientes na dentição permanente completa)
            </span>
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" value="orthodontic" {...register('planningOpinion')} />
              Ortodôntico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortho_surgical" {...register('planningOpinion')} />
              Orto-cirúrgico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orthopedic" {...register('planningOpinion')} />
              Ortopédico
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Controller
            name="upperArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio do escaneamento do arco superior"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.upperArchScan?.message}
              />
            )}
          />
          <Controller
            name="lowerArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio do escaneamento do arco inferior"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.lowerArchScan?.message}
              />
            )}
          />
          <Controller
            name="cephalometric"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio telerradiografia de perfil"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.cephalometric?.message}
              />
            )}
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Imagens
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(opcional)</span>
          </legend>
          <div className="grid gap-4 sm:grid-cols-3">
            {IMAGE_FIELDS.map(({ field, label }) => (
              <Controller
                key={field}
                name={field}
                control={control}
                render={({ field: rhfField }) => (
                  <FileUpload
                    label={label}
                    value={rhfField.value ?? null}
                    onChange={rhfField.onChange}
                    accept="image/*"
                    error={errors[field]?.message}
                  />
                )}
              />
            ))}
          </div>
        </fieldset>

        {isBranchesError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar os dados da filial.
          </p>
        )}
        {isOrthodontistsError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar a lista de ortodontistas.
          </p>
        )}
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isBranchesError && !isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível enviar os arquivos. Tente novamente.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!canSubmit} isLoading={isSubmitting}>
            {isSubmitting ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
      </form>
    </div>
  )
}
