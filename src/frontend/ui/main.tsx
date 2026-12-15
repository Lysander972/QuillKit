import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Option } from 'effect'
import { Sidebar } from './Sidebar.tsx'
import { CallLog } from './CallLog.tsx'
import { BrowserHostBridge } from '../host_client/BrowserHostBridge.ts'
import '../../../res/frontend/styles/tk-tokens.css'
import '../../../res/frontend/styles/sidebar.css'

/** @anchor frontend-readonly-surface */
export class SidebarBootstrap {
  private constructor() {}

  static {
    const element: HTMLElement = Option.getOrThrow(
      Option.fromNullishOr(document.querySelector<HTMLElement>('#root')),
    )
    const root: Root = createRoot(element)
    root.render(
      element.dataset.view === 'calls' ? (
        <CallLog connection={BrowserHostBridge.connectCallLog()} />
      ) : (
        <Sidebar bridge={BrowserHostBridge.connect()} />
      ),
    )
  }
}
