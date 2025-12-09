
import { CampaignsClient } from './_components/campaigns-client'
import { Suspense } from 'react'
import { LoadingSpinner } from '@/components/ui/loading-spinner'

export default function CampaignsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-purple-100">
      <Suspense fallback={<LoadingSpinner />}>
        <CampaignsClient />
      </Suspense>
    </div>
  )
}
