import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { data, Evaluator, Lexer, Parser, type Expr } from '@actions/expressions'
import type { FunctionDefinition } from '@actions/expressions/funcs/info'
import {
  convertWorkflowTemplate,
  NoOperationTraceWriter,
  parseWorkflow,
  type TemplateParseResult,
  type WorkflowTemplate,
} from '@actions/workflow-parser'
import type { WorkflowJob } from '@actions/workflow-parser/model/workflow-template'
import type { StringToken } from '@actions/workflow-parser/templates/tokens/string-token'
import { Option } from 'effect'
import type { FrontendStepRegistration } from './FrontendConfigurationSteps.ts'

interface PublicationWorld {
  publishes: boolean
}

export class StaticSitePublishSteps {
  private constructor() {}

  public static register(steps: FrontendStepRegistration): void {
    steps.When(
      'CI 接收 {string} 事件和引用 {string}，工具检查结果为 {string}、审计结果为 {string}',
      async function (
        this: PublicationWorld,
        eventName: string,
        ref: string,
        toolsResult: string,
        auditResult: string,
      ): Promise<void> {
        const job: WorkflowJob = await StaticSitePublishSteps.job('publish')
        assert.deepEqual(
          Option.getOrThrow(Option.fromUndefinedOr(job.needs)).map(
            (item: StringToken): string => item.value,
          ),
          ['tools', 'audit'],
        )
        this.publishes = StaticSitePublishSteps.schedules(
          job,
          eventName,
          ref,
          toolsResult === 'success' && auditResult === 'success',
        )
      },
    )
    steps.Then('静态站点发布作业执行', function (this: PublicationWorld): void {
      assert.equal(this.publishes, true)
    })
    steps.Then('静态站点发布作业跳过', function (this: PublicationWorld): void {
      assert.equal(this.publishes, false)
    })
  }

  private static async job(id: string): Promise<WorkflowJob> {
    const parsed: TemplateParseResult = parseWorkflow(
      { name: 'ci.yml', content: await readFile('.github/workflows/ci.yml', 'utf8') },
      new NoOperationTraceWriter(),
    )
    parsed.context.errors.check()
    const workflow: WorkflowTemplate = await convertWorkflowTemplate(
      parsed.context,
      Option.getOrThrow(Option.fromNullishOr(parsed.value)),
    )
    parsed.context.errors.check()
    return Option.getOrThrow(
      Option.fromUndefinedOr(
        workflow.jobs.find((item: WorkflowJob): boolean => item.id.value === id),
      ),
    )
  }

  private static schedules(
    job: WorkflowJob,
    eventName: string,
    ref: string,
    success: boolean,
  ): boolean {
    const github: data.Dictionary = new data.Dictionary()
    github.add('event_name', new data.StringData(eventName))
    github.add('ref', new data.StringData(ref))
    const context: data.Dictionary = new data.Dictionary()
    context.add('github', github)
    return StaticSitePublishSteps.evaluate(job.if.expression, context, success)
  }

  private static evaluate(condition: string, context: data.Dictionary, success: boolean): boolean {
    const successful: FunctionDefinition = {
      name: 'success',
      minArgs: 0,
      maxArgs: 0,
      call: (): data.BooleanData => new data.BooleanData(success),
    }
    const expression: Expr = new Parser(
      new Lexer(condition).lex().tokens,
      ['github'],
      [successful],
    ).parse()
    const result: ReturnType<Evaluator['evaluate']> = new Evaluator(
      expression,
      context,
      new Map([[successful.name, successful]]),
    ).evaluate()
    assert.ok(result instanceof data.BooleanData)
    return result.value
  }
}
