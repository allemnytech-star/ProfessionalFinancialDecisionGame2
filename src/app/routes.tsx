import { createBrowserRouter } from 'react-router'
import Shell from './Shell'
import Overview from '../pages/Overview'
import CashNow from '../pages/CashNow'
import CashAhead from '../pages/CashAhead'
import Drivers from '../pages/Drivers'
import Risks from '../pages/Risks'
import Simulate from '../pages/Simulate'
import Optimize from '../pages/Optimize'
import Decisions from '../pages/Decisions'
import Actions from '../pages/Actions'
import Outcomes from '../pages/Outcomes'
import Learning from '../pages/Learning'
import Agents from '../pages/Agents'
import Audit from '../pages/Audit'
import Data from '../pages/Data'
import Settings from '../pages/Settings'
import NotFound from '../pages/NotFound'
import RouteError from '../pages/RouteError'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export const router = createBrowserRouter(
  [
    {
      path: '/',
      Component: Shell,
      ErrorBoundary: RouteError,
      children: [
        { index: true, Component: Overview },
        { path: 'world', lazy: () => import('../pages/World').then((m) => ({ Component: m.default })) },
        { path: 'cash-now', Component: CashNow },
        { path: 'cash-ahead', Component: CashAhead },
        { path: 'drivers', Component: Drivers },
        { path: 'risks', Component: Risks },
        { path: 'simulate', Component: Simulate },
        { path: 'optimize', Component: Optimize },
        { path: 'decisions', Component: Decisions },
        { path: 'actions', Component: Actions },
        { path: 'outcomes', Component: Outcomes },
        { path: 'learning', Component: Learning },
        { path: 'agents', Component: Agents },
        { path: 'audit', Component: Audit },
        { path: 'data', Component: Data },
        { path: 'settings', Component: Settings },
        { path: '*', Component: NotFound },
      ],
    },
  ],
  { basename },
)
