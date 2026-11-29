import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router'
import { Button, EmptyState } from '../ui/primitives'

export default function RouteError() {
  const { t } = useTranslation()
  const err = useRouteError()
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <EmptyState
        icon={<TriangleAlert className="size-6" />}
        title={t('error.title')}
        body={err instanceof Error ? err.message : String(err)}
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            {t('error.reload')}
          </Button>
        }
      />
    </div>
  )
}
