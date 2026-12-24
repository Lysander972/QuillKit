import { z } from 'zod'
import {
  ExecutableRequirements,
  type GherkinBlock,
} from '@lilysandros/requirements-trace/ExecutableRequirements'
import { RequirementsSteps } from './RequirementsSteps.ts'
import { ConversionBehaviorSteps } from '../domain/ConversionBehaviorSteps.ts'
import { FrontendConfigurationSteps } from '../frontend/FrontendConfigurationSteps.ts'
import { FrontendBehaviorSteps } from '../frontend/FrontendBehaviorSteps.ts'
import { LanguageBehaviorSteps } from '../frontend/LanguageBehaviorSteps.ts'
import { RuntimeFileSteps } from '../runtime/RuntimeFileSteps.ts'
import { RuntimeHostSteps } from '../runtime/RuntimeHostSteps.ts'
import { EntityScanSteps } from '../runtime/EntityScanSteps.ts'
import type { RequirementSteps } from '@lilysandros/requirements-trace/RequirementSteps'
import { CommandDiagnosticsFailure } from '@lilysandros/requirements-trace/CommandDiagnosticsFailure'
import { Option } from 'effect'

const chunks: Buffer[] = []
for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
const blocks: readonly GherkinBlock[] = z
  .array(ExecutableRequirements.blockSchema)
  .parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))

try {
  process.exitCode = await ExecutableRequirements.execute(
    process.cwd(),
    blocks,
    (steps: RequirementSteps): void => {
      RequirementsSteps.register(steps)
      ConversionBehaviorSteps.register(steps)
      RuntimeFileSteps.register(steps)
      FrontendConfigurationSteps.register(steps)
      FrontendBehaviorSteps.register(steps)
      LanguageBehaviorSteps.register(steps)
      RuntimeHostSteps.register(steps)
      EntityScanSteps.register(steps)
    },
  )
} catch (error: unknown) {
  if (!(error instanceof CommandDiagnosticsFailure)) throw error
  Option.getOrThrow(Option.fromUndefinedOr(process.send)).bind(process)(error.details.diagnostics)
  process.exitCode = 1
}
