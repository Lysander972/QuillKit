import { Option } from 'effect'
import type { Observable, Subscription } from 'rxjs'
import type { Logger } from 'pino'

export class InvocationSubscription {
  private active: Option.Option<Subscription> = Option.none()

  public constructor(
    private readonly logger: Logger,
    private readonly failureMessage: string,
  ) {}

  public start<Value>(
    observable: () => Observable<Value>,
    publish: (value: Value) => Promise<void>,
  ): void {
    if (Option.isSome(this.active)) return
    let pending: Option.Option<Value> = Option.none()
    let publishing: boolean = false
    const deliver: () => Promise<void> = async (): Promise<void> => {
      publishing = true
      try {
        while (Option.isSome(pending)) {
          const current: Value = pending.value
          pending = Option.none()
          await publish(current)
        }
      } finally {
        publishing = false
      }
    }
    const failure: (error: Error) => void = (error: Error): void => {
      this.logger.error({ err: error }, this.failureMessage)
    }
    const subscription: Subscription = observable().subscribe({
      next: (value: Value): void => {
        pending = Option.some(value)
        if (!publishing) void deliver().catch(failure)
      },
      error: failure,
    })
    subscription.add((): void => {
      pending = Option.none()
    })
    this.active = Option.some(subscription)
  }

  public stop(): void {
    if (Option.isSome(this.active)) this.active.value.unsubscribe()
    this.active = Option.none()
  }
}
