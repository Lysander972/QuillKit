import assert from 'node:assert/strict'
import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import pino from 'pino'
import type { Logger } from 'pino'
import { FrontendLog } from '../../../src/frontend/plugin/FrontendLog.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { VsCodeHostStartup, type VsCodeHost } from '../../../src/frontend/plugin/VsCodeHost.ts'
import type { StartupReport } from '../../../src/toolkit/workspace/host/composition/StartupPhase.ts'
import type { ViewProgress } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { SidebarConnection } from '../../../src/frontend/host_client/BrowserHostBridge.ts'
import {
  SidebarAction,
  SidebarMessages,
  type SidebarState,
} from '../../../src/frontend/host_client/SidebarMessages.ts'
import {
  SetupStatus,
  SetupTargets,
  type SetupCard,
  type SetupCardId,
} from '../../../src/frontend/host_client/SetupTargets.ts'
import { PreviewScenario } from '../../../src/preview/scenes/PreviewScenario.ts'
import { CanvasExample } from '../../../src/preview/build/CanvasExample.ts'
import {
  FinishedInvocationEvent,
  InvocationOutcome,
  InvocationRecordsService,
  StartedInvocationEvent,
  type InvocationStatistics,
} from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'
import type { FrontendStepRegistration } from './FrontendConfigurationSteps.ts'
import { StaticSitePublishSteps } from './StaticSitePublishSteps.ts'
import { TestArtifactSteps } from './TestArtifactSteps.ts'

interface LogWorld {
  errors: string[]
}

interface PreviewWorld {
  activeStates: SidebarState[]
  releasedStates: SidebarState[]
}

interface ExampleImageWorld {
  rendered: Uint8Array
}

interface StatisticsWorld {
  statistics: readonly InvocationStatistics[]
  reopened: readonly InvocationStatistics[]
}

interface StartupWorld {
  startupPhases: string[]
  progress: ViewProgress[]
  projectName: string
}

export class FrontendBehaviorSteps {
  private constructor() {}

  public static register(steps: FrontendStepRegistration): void {
    FrontendBehaviorSteps.registerStartup(steps)
    StaticSitePublishSteps.register(steps)
    TestArtifactSteps.register(steps)
    steps.When(
      '用保存示例图的正式入口绘制 Canvas 首帧',
      { timeout: 15_000 },
      async function (this: ExampleImageWorld): Promise<void> {
        this.rendered = await CanvasExample.render()
      },
    )
    steps.Then(
      '绘制的 PNG 与显式出图保存的图片字节一致',
      async function (this: ExampleImageWorld): Promise<void> {
        await FrontendBehaviorSteps.assertSavedExample(this.rendered)
      },
    )
    steps.When(
      '将另一张有效 PNG 用作显式出图的 Canvas 示例',
      async function (this: ExampleImageWorld): Promise<void> {
        this.rendered = await readFile('test/data/projects/水果切切切/图片/贴图/封面图.png')
      },
    )
    steps.Then(
      '示例图片比对只报告简短的图片过期错误',
      async function (this: ExampleImageWorld): Promise<void> {
        await assert.rejects(FrontendBehaviorSteps.assertSavedExample(this.rendered), {
          name: 'AssertionError',
          message: '保存的 Canvas 示例 PNG 已过期',
        })
      },
    )
    steps.When(
      '前端日志用组件 {string} 记录消息 {string} 和带换行的嵌套错误',
      function (this: LogWorld, component: string, message: string): void {
        const errors: string[] = []
        const unexpectedLevel: () => never = (): never => assert.fail('嵌套错误应交给 error')
        const output: FrontendLog = new FrontendLog({
          trace: unexpectedLevel,
          debug: unexpectedLevel,
          info: unexpectedLevel,
          warn: unexpectedLevel,
          error(text: string): void {
            assert.equal(text, text.replaceAll('\r', '').replaceAll('\n', ''))
            errors.push(text)
          },
        })
        output.logger.child({ component }).error(
          {
            err: new Failure(
              'test-address',
              '地址解析失败',
              {},
              { cause: new Failure('test-protocol', '无协议\n地址', {}) },
            ),
          },
          message,
        )
        this.errors = errors
      },
    )
    steps.Then(
      '日志通道的 error 方法收到组件 {string}、消息 {string} 和错误 {string} 的单行正文',
      function (this: LogWorld, component: string, message: string, errorText: string): void {
        assert.deepEqual(this.errors, [`[${component}] ${message} | ${errorText}`])
      },
    )
    steps.When(
      '两个观察者连接预览场景，释放其中一个后使用场景配置卡 {string}',
      function (this: PreviewWorld, cardId: string): void {
        const bridge: SidebarConnection = PreviewScenario.connect(PreviewScenario.initial)
        const activeStates: SidebarState[] = []
        const releasedStates: SidebarState[] = []
        const releaseActive: () => void = bridge.subscribe((state: SidebarState): void => {
          activeStates.push(SidebarMessages.stateSchema.parse(state))
        })
        const releaseBeforeChange: () => void = bridge.subscribe((state: SidebarState): void => {
          releasedStates.push(SidebarMessages.stateSchema.parse(state))
        })
        releaseBeforeChange()
        try {
          bridge.send({
            action: SidebarAction.Configure,
            target: Option.some(SetupTargets.cardIdSchema.parse(cardId)),
          })
        } finally {
          releaseActive()
        }
        this.activeStates = activeStates
        this.releasedStates = releasedStates
      },
    )
    steps.Then(
      '只有仍连接的观察者收到配置卡 {string} 就绪，其余卡片保留初始状态',
      function (this: PreviewWorld, cardId: string): void {
        const target: SetupCardId = SetupTargets.cardIdSchema.parse(cardId)
        assert.equal(this.activeStates.length, 2)
        assert.deepEqual(this.releasedStates, this.activeStates.slice(0, 1))
        const current: SidebarState = Option.getOrThrow(
          Option.fromUndefinedOr(this.activeStates[1]),
        )
        const selected: SetupCard = Option.getOrThrow(
          Option.fromUndefinedOr(
            current.targets.find((card: SetupCard): boolean => card.id === target),
          ),
        )
        assert.equal(selected.status, SetupStatus.Ready)
        assert.equal(selected.canApply, false)
        assert.deepEqual(
          current.targets.filter((card: SetupCard): boolean => card.id !== target),
          PreviewScenario.initial.targets.filter((card: SetupCard): boolean => card.id !== target),
        )
      },
    )
    steps.When(
      '工具 {string} 在一次运行中各有一次成功、失败、取消和进行中调用，再打开新一轮运行',
      async function (this: StatisticsWorld, operation: string): Promise<void> {
        const logger: Logger = pino({ enabled: false })
        await using records = InvocationRecordsService.open(logger)
        const outcomes: readonly InvocationOutcome[] = [
          InvocationOutcome.Succeeded,
          InvocationOutcome.Failed,
          InvocationOutcome.Canceled,
        ]
        for (const [index, outcome] of outcomes.entries()) {
          const id: string = String(index)
          records.run(new StartedInvocationEvent(id, operation, index * 2))
          records.run(new FinishedInvocationEvent(id, index * 2 + 1, outcome, []))
        }
        records.run(new StartedInvocationEvent('running', operation, 6))
        this.statistics = records.statistics()
        await using reopened = InvocationRecordsService.open(logger)
        this.reopened = reopened.statistics()
      },
    )
    steps.Then(
      '工具 {string} 的原运行显示 {int} 次调用、成功率 {float}，新运行暂无统计',
      function (
        this: StatisticsWorld,
        operation: string,
        calls: number,
        successRate: number,
      ): void {
        assert.equal(this.statistics.length, 1)
        assert.partialDeepStrictEqual(this.statistics[0], {
          operation,
          started: calls,
          successRate: Option.some(successRate),
        })
        assert.deepEqual(this.reopened, [])
      },
    )
  }

  private static async assertSavedExample(rendered: Uint8Array): Promise<void> {
    const saved: Buffer = await readFile('test/data/canvas-render/level-select.png')
    assert.ok(saved.equals(rendered), '保存的 Canvas 示例 PNG 已过期')
  }

  private static registerStartup(steps: FrontendStepRegistration): void {
    steps.When(
      '为前端 Host 打开缺少根设置的工程，随后补齐名为 {string} 的根设置并重试',
      { timeout: 30_000 },
      async function (this: StartupWorld, projectName: string): Promise<void> {
        await mkdir('_build/tests', { recursive: true })
        await using project: Awaited<ReturnType<typeof mkdtempDisposable>> =
          await mkdtempDisposable(resolve('_build/tests/bdd-frontend-startup-'))
        // @non-manual-path 按扩展启动约定加载正式发布字体。
        const fontFullPath: string = resolve('res/fonts/Alibaba-Puhui_Medium.ttf')
        const phases: string[] = []
        const progress: ViewProgress[] = []
        const logger: Logger = pino({ enabled: false })
        const startup: StartupReport = {
          phase: phases.push.bind(phases),
          viewProgress: progress.push.bind(progress),
        }
        const open: () => Promise<VsCodeHost> = (): Promise<VsCodeHost> =>
          VsCodeHostStartup.open(
            project.path,
            0,
            logger,
            fontFullPath,
            Option.none(),
            Option.some(startup),
          )
        await assert.rejects(open)
        assert.deepEqual(phases, ['resources', 'scan'])
        assert.deepEqual(progress, [])
        phases.length = 0
        await writeFile(
          join(project.path, 'setting.json'),
          JSON.stringify({ guid: 'frontend-bdd', name: projectName, mainMap: '' }),
        )
        const session: VsCodeHost = await open()
        try {
          const workspace: Awaited<ReturnType<VsCodeHost['component']['readWorkspaceStatus']>> =
            await session.component.readWorkspaceStatus(new AbortController().signal)
          this.projectName = workspace.settings.name
          this.startupPhases = phases
          this.progress = progress
        } finally {
          await session.close()
        }
        await assert.rejects(fetch(session.endpoint))
      },
    )
    steps.Then(
      '重试依次交付资源、扫描、视图生成、视图发布及 MCP 阶段，并读到工程名 {string}',
      function (this: StartupWorld, projectName: string): void {
        assert.deepEqual(this.startupPhases, ['resources', 'scan', 'views', 'view-delivery', 'mcp'])
        assert.equal(this.projectName, projectName)
      },
    )
    steps.Then('视图进度从零逐项达到实际总数', function (this: StartupWorld): void {
      const total: number = this.progress.length - 1
      assert.ok(total > 0)
      assert.deepEqual(
        this.progress,
        Array.from({ length: total + 1 }, (_value: unknown, completed: number): ViewProgress => ({
          completed,
          total,
        })),
      )
    })
  }
}
