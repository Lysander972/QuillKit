import type { ViewProgress } from '../../delivery/presentation/views/ProjectViews.ts'

// jscpd:ignore-start — 启动阶段是独立协议词表，其他枚举只有声明结构相似。
export enum StartupPhase {
  Checking = 'checking',
  Configuration = 'configuration',
  Loading = 'loading',
  Resources = 'resources',
  Scan = 'scan',
  Assets = 'assets',
  Views = 'views',
  ViewDelivery = 'view-delivery',
  Mcp = 'mcp',
  Language = 'language',
  Sidebar = 'sidebar',
  Setup = 'setup',
  Stopping = 'stopping',
}
// jscpd:ignore-end

export interface StartupReport {
  phase(phase: StartupPhase): void
  viewProgress(progress: ViewProgress): void
}
