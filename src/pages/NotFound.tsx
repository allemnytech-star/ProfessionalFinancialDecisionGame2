import { Compass } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, EmptyState } from '../ui/primitives'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="py-16">
      <EmptyState
        icon={<Compass className="size-6" />}
        title={t('notfound.title')}
        body={t('notfound.body')}
        action={
          <Button to="/" variant="primary">
            {t('notfound.back')}
          </Button>
        }
      />
    </div>
  )
}
