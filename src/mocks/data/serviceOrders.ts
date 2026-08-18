import type { ServiceOrder } from '@/@types'

const initialServiceOrders: ServiceOrder[] = [
  {
    id: 'os-1',
    number: 'OS-04821',
    branchId: 'branch-1',
    branchName: 'Unidade Matriz',
    documentationCenterName: 'OrtoDoc Imagem',
    orthodontistName: 'Dra. Beatriz Nogueira',
    orthodontistEmail: 'beatriz.nogueira@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'ortodontico',
    status: 'concluida',
    adminChanged: true,
    files: {
      upperArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-1-arco-superior.stl?alt=media',
      lowerArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-1-arco-inferior.stl?alt=media',
      cephalometric:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-1-telerradiografia.jpg?alt=media',
    },
    diagnosticReportUrl: 'https://example.com/reports/os-1-diagnostico.pdf',
    treatmentPlanReportUrl: 'https://example.com/reports/os-1-plano.pdf',
    createdAt: '2026-07-28T10:00:00.000Z',
  },
  {
    id: 'os-2',
    number: 'OS-04820',
    branchId: 'branch-1',
    branchName: 'Unidade Matriz',
    documentationCenterName: 'OrtoDoc Imagem',
    orthodontistName: 'Dr. Rafael Tomizawa',
    orthodontistEmail: 'rafael.tomizawa@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'orto_cirurgico',
    status: 'aguardando_analise',
    adminChanged: false,
    files: {
      upperArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-2-arco-superior.stl?alt=media',
      lowerArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-2-arco-inferior.stl?alt=media',
      cephalometric:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-1%2Fos-2-telerradiografia.jpg?alt=media',
    },
    createdAt: '2026-07-27T10:00:00.000Z',
  },
  {
    id: 'os-3',
    number: 'OS-04817',
    branchId: 'branch-2',
    branchName: 'Unidade Sul',
    documentationCenterName: 'OrtoDoc Imagem',
    orthodontistName: 'Dra. Fernanda Reis',
    orthodontistEmail: 'fernanda.reis@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'ortodontico',
    status: 'em_analise',
    adminChanged: false,
    files: {
      upperArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-2%2Fos-3-arco-superior.stl?alt=media',
      lowerArchScan:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-2%2Fos-3-arco-inferior.stl?alt=media',
      cephalometric:
        'https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/service-orders%2Fbranch-2%2Fos-3-telerradiografia.jpg?alt=media',
    },
    createdAt: '2026-07-23T10:00:00.000Z',
  },
]

export const serviceOrdersFixture: ServiceOrder[] = initialServiceOrders.map((os) => ({
  ...os,
  files: { ...os.files },
}))

// The POST/PATCH handlers mutate this shared array. Tests that create or
// update a service order must call this in afterEach to restore the seeded
// state for later tests in the same file.
export function resetServiceOrdersFixture() {
  serviceOrdersFixture.length = 0
  serviceOrdersFixture.push(
    ...initialServiceOrders.map((os) => ({ ...os, files: { ...os.files } })),
  )
}
