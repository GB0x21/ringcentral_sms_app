
import { ContactsClient } from './_components/contacts-client'
import { Suspense } from 'react'
import { LoadingSpinner } from '@/components/ui/loading-spinner'

export default function ContactsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-100">
      <Suspense fallback={<LoadingSpinner />}>
        <ContactsClient />
      </Suspense>
    </div>
  )
}
