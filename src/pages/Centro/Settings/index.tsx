import { useState } from 'react'
import Button from '@/components/Button'
import CreateOrthodontistAccountModal from '@/pages/Settings/CreateOrthodontistAccountModal'

export default function CentroSettingsPage() {
  const [isModalOpen, setModalOpen] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Configurações</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          Criar conta de ortodontista
        </Button>
      </div>

      <CreateOrthodontistAccountModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
