import { ArrowLeftRight, Building2, Construction, Landmark, Scale, Users, Vault, Warehouse } from 'lucide-react'
import type { CashItem, District } from '../engine'
import type { Tone } from '../ui/primitives'

export type Zone = Exclude<District, 'treasury'>
export type Provenance = 'actual' | 'committed' | 'expected' | 'uncertain'

/** Which district a cash item travels to or from. */
export function zoneOf(i: CashItem): Zone {
  switch (i.cat) {
    case 'pipeline':
      return 'pipeline'
    case 'receivables':
    case 'retainers':
      return 'receivables'
    case 'financing':
      return 'reserves'
    case 'payroll':
    case 'social':
      return 'payroll'
    case 'vat':
      return 'tax'
    default:
      return 'payables'
  }
}

/** Epistemic label of a forecast item. Facts, expectations and hypotheses stay visibly distinct. */
export function provOf(i: CashItem): Provenance {
  if (i.cat === 'pipeline') return 'uncertain'
  if (i.dir === 'in') return 'expected'
  return 'committed'
}

export const PROV_TONE: Record<Provenance, Tone> = { actual: 'neutral', committed: 'accent', expected: 'safe', uncertain: 'watch' }

export const DISTRICT_ICONS: Record<District, typeof Landmark> = {
  treasury: Landmark,
  receivables: Building2,
  pipeline: Construction,
  reserves: Vault,
  fx: ArrowLeftRight,
  payables: Warehouse,
  tax: Scale,
  payroll: Users,
}
