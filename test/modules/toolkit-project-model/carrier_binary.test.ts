import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { CarrierBinary, CarrierBinaryFailure } from '../../../src/toolkit/project/CarrierBinary.ts'

export class CarrierBinaryTest {
  static {
    describe('载体二进制 V1', (): void => {
      it.each([
        '方法汇总/mec.mech',
        '方法汇总/map.map',
        '颜色对对碰/map.map',
        '兔兔回家_release/main.map',
      ])('保留 %s 的全部原生字节', async (fixture: string): Promise<void> => {
        const source: Buffer = await readFile(
          new URL(`../../data/projects/${fixture}`, import.meta.url),
        )
        const tree: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(source)
        expect(Buffer.from(CarrierBinary.write(tree))).toEqual(source)
      })

      it('用具名异常报告无效文件头', (): void => {
        expect((): void => {
          CarrierBinary.read(Uint8Array.of(0))
        }).toThrow(CarrierBinaryFailure)
      })
    })
  }
}
