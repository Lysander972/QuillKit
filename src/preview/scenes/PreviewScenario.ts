import { Option } from 'effect'
import { type SidebarRequest, type SidebarState, SidebarAction } from 'quillkit/sidebar/messages'
import type { SidebarConnection } from 'quillkit/sidebar/bridge'
import { SetupTargets } from 'quillkit/sidebar/setup'
import type { SetupCard } from 'quillkit/sidebar/setup'
import { SetupStatus } from 'quillkit/sidebar/setup'
import { VersionStatus } from 'quillkit/sidebar/messages'

interface PreviewSubscription {
  readonly state: (state: SidebarState) => void
}

/** @anchor preview-scenes */
export class PreviewScenario {
  public static readonly initial: SidebarState = {
    starting: false,
    startupStages: [],
    status: '水果切切切 · files',
    endpoint: '模拟宿主 · 无在线连接',
    version: '0.1.0',
    error: '',
    tools: [
      {
        title: '工程与读取',
        tools: [
          {
            name: 'read_entities_by_name',
            title: '查找实体',
            description: '按名称子串查找工程实体。',
            inputSchema:
              '{"type":"object","properties":{"name_pattern":{"type":"string"}},"required":["name_pattern"]}',
            outputSchema: '{"type":"object","properties":{"entities":{"type":"array"}}}',
          },
        ],
      },
    ],
    toolStatistics: [{ name: 'read_entities_by_name', calls: 4, successRate: 0.75, latency: null }],
    sessions: [],
    targets: SetupTargets.cards.map((card: SetupCard): SetupCard => ({
      ...card,
      status: SetupStatus.Pending,
      detail: '需要写入',
      canApply: true,
    })),
    update: { status: VersionStatus.Idle, label: '' },
  }
  private state: SidebarState
  private readonly subscriptions: Set<PreviewSubscription> = new Set()
  private constructor(initial: SidebarState) {
    this.state = initial
  }

  /** @anchor preview-scenes */
  public static connect(initial: SidebarState): SidebarConnection {
    const scenario: PreviewScenario = new PreviewScenario(initial)
    return {
      send: (request: SidebarRequest): void => {
        scenario.send(request)
      },
      subscribe: (listener: (state: SidebarState) => void): (() => void) => {
        const subscription: PreviewSubscription = { state: listener }
        scenario.subscriptions.add(subscription)
        listener(scenario.state)
        return (): void => {
          scenario.subscriptions.delete(subscription)
        }
      },
    }
  }

  private send(request: SidebarRequest): void {
    switch (request.action) {
      case SidebarAction.Ready:
        break
      case SidebarAction.Configure: {
        const targetId: SetupCard['id'] = Option.getOrThrow(request.target)
        const target: SetupCard = Option.getOrThrow(
          Option.fromNullishOr(
            this.state.targets.find((entry: SetupCard): boolean => entry.id === targetId),
          ),
        )
        this.state = {
          ...this.state,
          status: '水果切切切 · ' + target.title + ' 模拟配置完成',
          targets: this.state.targets.map((card: SetupCard): SetupCard =>
            card.id === targetId
              ? { ...card, status: SetupStatus.Ready, detail: '配置已就绪', canApply: false }
              : card,
          ),
        }
        break
      }
      case SidebarAction.Version:
        this.state = { ...this.state, update: { status: VersionStatus.Current, label: '已是最新' } }
        break
      case SidebarAction.VersionOpen:
        return
    }
    for (const subscription of this.subscriptions) subscription.state(this.state)
  }
}
