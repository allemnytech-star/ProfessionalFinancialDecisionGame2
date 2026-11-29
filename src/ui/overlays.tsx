import { X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { usePrefs, useUi } from '../store'
import { cn, Heading, IconButton } from './primitives'

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
}

/** Panel sliding from the inline-end edge (right in LTR, left in RTL). */
export function Drawer({ open, onClose, title, subtitle, children, footer, width = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: 'md' | 'lg' }) {
  const rtl = usePrefs((p) => p.locale === 'ar')
  const reduce = useReducedMotion()
  const { t } = useTranslation()
  useEscape(open, onClose)
  const off = reduce ? 0 : rtl ? '-100%' : '100%'
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            className={cn('absolute inset-y-0 end-0 flex w-full flex-col border-s border-line bg-surface shadow-pop', width === 'lg' ? 'max-w-2xl' : 'max-w-md')}
            initial={{ x: off }}
            animate={{ x: 0 }}
            exit={{ x: off }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <Heading level={2}>{title}</Heading>
                {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
              </div>
              <IconButton label={t('common.close')} onClick={onClose}>
                <X className="size-4" />
              </IconButton>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <footer className="border-t border-line px-5 py-3">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Dialog({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTranslation()
  useEscape(open, onClose)
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-lg rounded-card border border-line bg-surface shadow-pop"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <Heading level={2}>{title}</Heading>
              <IconButton label={t('common.close')} onClick={onClose}>
                <X className="size-4" />
              </IconButton>
            </header>
            <div className="px-5 py-4">{children}</div>
            {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Toaster() {
  const toasts = useUi((u) => u.toasts)
  const dismiss = useUi((u) => u.dismiss)
  const tone = { neutral: 'bg-ink', safe: 'bg-safe', watch: 'bg-watch', breach: 'bg-breach' }
  return (
    <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="pointer-events-auto flex overflow-hidden rounded-card border border-line bg-surface shadow-pop"
            onClick={() => dismiss(t.id)}
          >
            <span className={cn('w-1 shrink-0', tone[t.tone])} />
            <div className="px-4 py-3">
              <p className="text-sm font-medium text-ink">{t.title}</p>
              {t.body && <p className="mt-0.5 text-xs text-ink-3">{t.body}</p>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
