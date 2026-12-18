import { describe, expect, it } from 'vitest'
import { snapOffset, snapZoomFactor, type ScrollSnapPoint } from '../snap-points'

describe('ScrollView 固定吸附点', () => {
  it('顺序与重复不改变结果，等距时较小的点先命中，原数组不变', () => {
    const points = Object.freeze([200, { value: 120 }, 120, 40])
    expect(snapOffset(0, points, 100, 1, 300)).toBe(40)
    expect(snapOffset(80, points, 100, 1, 300)).toBe(40)
    expect(snapOffset(80.01, points, 100, 1, 300)).toBe(120)
    expect(snapOffset(295, points, 100, 1, 300)).toBe(200)
    expect(snapZoomFactor(1.5, [2, { value: 1 }, 2], 0.5, 3)).toBe(1)
  })

  it('在同一轴混合对齐方式，先缩放内容坐标再减去视口对齐量', () => {
    const points = [
      { value: 100, alignment: 'near' },
      { value: 100, alignment: 'center' },
      { value: 100, alignment: 'far' },
    ] as const
    expect(snapOffset(180, points, 120, 2, 400)).toBe(200)
    expect(snapOffset(140, points, 120, 2, 400)).toBe(140)
    expect(snapOffset(82, points, 120, 2, 400)).toBe(80)
    expect(snapOffset(140, points, 80, 2, 400)).toBe(120)
    expect(snapOffset(40, points, 80, 0.5, 400)).toBe(50)
  })

  it('先比较目标点再钳制结果，越界点不提前参与边界处的距离比较', () => {
    expect(snapOffset(10, [{ value: 10, alignment: 'far' }, 50], 100, 1, 300)).toBe(50)
    expect(snapOffset(10, [{ value: 10, alignment: 'far' }], 100, 1, 300)).toBe(0)
    expect(snapOffset(190, [300], 100, 1, 200)).toBe(200)
    expect(snapZoomFactor(0.7, [0.1], 0.5, 2)).toBe(0.5)
    expect(snapZoomFactor(1.7, [3], 0.5, 2)).toBe(2)
  })
})

describe('ScrollView 重复吸附点', () => {
  // 对照 ScrollPresenterSnapPointTests.cs 中两条 SnapToFirstRepeated* 用例。
  it('只落到区间内的实际实例上，不把未对齐的起止端点当吸附点', () => {
    const points = [{ offset: 50, interval: 60, start: 10, end: 270 }]
    expect(snapOffset(15, points, 0, 1, 400)).toBe(50)
    expect(snapOffset(95, points, 0, 1, 400)).toBe(110)
    expect(snapOffset(270, points, 0, 1, 400)).toBe(230)
    const zooms = [{ offset: 5, interval: 6, start: 1, end: 9 }]
    expect(snapZoomFactor(1.5, zooms, 1, 10)).toBe(5)
    expect(snapZoomFactor(8.9, zooms, 1, 10)).toBe(5)
  })

  it('以 offset 为锚点双向推算，在闭区间之外不吸附', () => {
    const points = [{ offset: 120, interval: 40, start: 40, end: 200 }]
    expect(snapOffset(39, points, 0, 1, 300)).toBe(39)
    expect(snapOffset(55, points, 0, 1, 300)).toBe(40)
    expect(snapOffset(60, points, 0, 1, 300)).toBe(40)
    expect(snapOffset(65, points, 0, 1, 300)).toBe(80)
    expect(snapOffset(180, points, 0, 1, 300)).toBe(160)
    expect(snapOffset(185, points, 0, 1, 300)).toBe(200)
    expect(snapOffset(201, points, 0, 1, 300)).toBe(201)
  })

  it('对齐和缩放同时作用于重复区间、锚点与步长', () => {
    const point = { offset: 80, interval: 30, start: 60, end: 140 }
    const center = [{ ...point, alignment: 'center' }] as const
    // [60,140] × 2 − 50 ⇒ [70,230]，候选为 110、170、230。
    expect(snapOffset(69, center, 100, 2, 300)).toBe(69)
    expect(snapOffset(70, center, 100, 2, 300)).toBe(110)
    expect(snapOffset(158, center, 100, 2, 300)).toBe(170)
    expect(snapOffset(233, center, 100, 2, 300)).toBe(233)
    expect(snapOffset(178, [{ ...point, alignment: 'far' }], 100, 2, 300)).toBe(180)
  })

  it('重复区间隔断两侧的固定点，空隙保留自然落点', () => {
    const points = [
      350,
      { offset: 230, interval: 40, start: 200, end: 300 },
      { offset: 60, interval: 40, start: 50, end: 150 },
      0,
    ]
    expect(snapOffset(49, points, 0, 1, 400)).toBe(0)
    expect(snapOffset(50, points, 0, 1, 400)).toBe(0)
    expect(snapOffset(51, points, 0, 1, 400)).toBe(60)
    expect(snapOffset(150, points, 0, 1, 400)).toBe(140)
    expect(snapOffset(151, points, 0, 1, 400)).toBe(151)
    expect(snapOffset(199, points, 0, 1, 400)).toBe(199)
    expect(snapOffset(200, points, 0, 1, 400)).toBe(230)
    expect(snapOffset(300, points, 0, 1, 400)).toBe(270)
    expect(snapOffset(301, points, 0, 1, 400)).toBe(350)
  })

  it('两个重复区间共享端点时先应用前一区间，重复声明幂等', () => {
    const left = { offset: 1, interval: 0.4, start: 1, end: 2 }
    const right = { offset: 2.2, interval: 0.5, start: 2, end: 3 }
    expect(snapZoomFactor(2, [right, left, left], 1, 3)).toBeCloseTo(1.8)
    expect(snapZoomFactor(2.01, [right, left, left], 1, 3)).toBeCloseTo(2.2)
  })

  it('十进制步长不因浮点尾差漏掉端点或在半步处选错方向', () => {
    const points = [{ offset: 0.3, interval: 0.1, start: 0.1, end: 0.7 }]
    expect(snapZoomFactor(0.11, points, 0.1, 1)).toBeCloseTo(0.1)
    expect(snapZoomFactor(0.15, points, 0.1, 1)).toBeCloseTo(0.1)
    expect(snapZoomFactor(0.150001, points, 0.1, 1)).toBeCloseTo(0.2)
    expect(snapZoomFactor(0.69, points, 0.1, 1)).toBeCloseTo(0.7)
    expect(snapZoomFactor(0.15, [0.1, 0.2], 0.1, 1)).toBe(0.1)
    const tenths = [{ start: 0, end: 3, offset: 0, interval: 0.1 }]
    expect(snapZoomFactor(1.2, tenths, 0.1, 3)).toBe(1.2)
  })

  it('万亿级候选无需逐项展开', () => {
    const points = [{ offset: 0, interval: 0.25, start: 0, end: 1e12 }]
    expect(snapOffset(1e12 - 0.3, points, 0, 1, 1e12)).toBe(1e12 - 0.25)
    expect(snapOffset(1e12 - 0.249, points, 0, 1, 1e12)).toBe(1e12 - 0.25)
  })
})

describe('ScrollView 方向键等短步输入的吸附', () => {
  it('对固定点只跳过当前项，正反向均取紧邻的点，跨多点则保留最近点', () => {
    const points = [600, 200, 0, 400, 200]
    expect(snapOffset(30, points, 0, 1, 600)).toBe(0)
    expect(snapOffset(30, points, 0, 1, 600, 0)).toBe(200)
    expect(snapOffset(170, points, 0, 1, 600, 200)).toBe(0)
    expect(snapOffset(230, points, 0, 1, 600, 200)).toBe(400)
    expect(snapOffset(570, points, 0, 1, 600, 600)).toBe(400)
    expect(snapOffset(570, points, 0, 1, 600, 0)).toBe(600)
    expect(snapOffset(200, points, 0, 1, 600, 200)).toBe(200)
  })

  it('起点偏离网格时，短步输入不会被吸到相反方向的点', () => {
    const points = [0, 350, 700]
    expect(snapOffset(53, points, 0, 1, 700)).toBe(0)
    expect(snapOffset(53, points, 0, 1, 700, 8)).toBe(350)
    expect(snapOffset(647, points, 0, 1, 700, 692)).toBe(350)
    const repeated = [{ start: 1, end: 4, offset: 1, interval: 1 }]
    expect(snapZoomFactor(1.2, repeated, 1, 4, 1.1)).toBe(2)
    expect(snapZoomFactor(3.8, repeated, 1, 4, 3.9)).toBe(3)
  })

  it('重复点按缩放与对齐后的真实相邻项推进，跨区间也能找到首尾的不齐整实例', () => {
    const points = [
      { offset: 80, interval: 40, start: 60, end: 168, alignment: 'center' },
      { value: 220, alignment: 'far' },
      0,
    ] as const
    // 200 px 视口、2 倍缩放后的实际落点为 0、60、140、220、240。
    expect(snapOffset(10, points, 200, 2, 400, 0)).toBe(60)
    expect(snapOffset(50, points, 200, 2, 400, 60)).toBe(0)
    expect(snapOffset(68, points, 200, 2, 400, 60)).toBe(140)
    expect(snapOffset(128, points, 200, 2, 400, 140)).toBe(60)
    expect(snapOffset(230, points, 200, 2, 400, 220)).toBe(240)
    expect(snapOffset(238, points, 200, 2, 400)).toBe(240)
    expect(snapOffset(238, points, 200, 2, 400, 240)).toBe(220)
    // 负的中心对齐值被边界钳制为 0，短步仍应能离开起点。
    expect(snapOffset(10, [{ value: 0, alignment: 'center' }, 200], 100, 1, 300, 0)).toBe(200)
  })

  it('十进制倍率和万亿级重复区间直接定位相邻步，越界时钳制', () => {
    const zooms = [{ start: 1, end: 3, offset: 1, interval: 0.1 }]
    expect(snapZoomFactor(1.21, zooms, 1, 3, 1.2)).toBeCloseTo(1.3)
    expect(snapZoomFactor(1.19, zooms, 1, 3, 1.2)).toBeCloseTo(1.1)
    expect(snapZoomFactor(1.21, zooms, 1, 1.25, 1.2)).toBe(1.25)
    expect(snapZoomFactor(1.19, [1, 1.2], 1.15, 3, 1.2)).toBe(1.15)
    const points = [{ start: 0, end: 1e12, offset: 0, interval: 10 }]
    expect(snapOffset(1e12 - 1, points, 0, 1, 1e12, 1e12)).toBe(1e12 - 10)
  })

  it('方向上没有后续点或输入处于自由区间时沿用原结果', () => {
    expect(snapOffset(230, [0, 200], 0, 1, 400, 200)).toBe(200)
    expect(snapOffset(30, [0, 200], 0, 1, 400, Number.NaN)).toBe(0)
    const repeated = [{ start: 10, end: 240, offset: 50, interval: 80 }]
    expect(snapOffset(20, repeated, 0, 1, 400, 50)).toBe(50)
    expect(snapOffset(230, repeated, 0, 1, 400, 210)).toBe(210)
    expect(snapOffset(250, repeated, 0, 1, 400, 210)).toBe(250)
  })
})

describe('ScrollView 吸附点容错', () => {
  it('忽略非法描述，不影响其余有效点', () => {
    const base = { offset: 100, start: 50, end: 150, interval: 10 }
    const points: ScrollSnapPoint[] = [
      Number.NaN,
      { value: Infinity },
      { ...base, start: 151 },
      { ...base, start: 150, offset: 150 },
      { ...base, interval: 0 },
      { ...base, interval: -1 },
      { ...base, interval: Infinity },
      { ...base, offset: 49 },
      { ...base, offset: 151 },
      { ...base, end: Number.NaN },
    ]
    expect(snapOffset(88, points, 0, 1, 200)).toBe(88)
    expect(snapOffset(88, [...points, 120], 0, 1, 200)).toBe(120)
    expect(snapZoomFactor(1.5, [Number.NaN, { ...base, interval: 0 }], 1, 3)).toBe(1.5)
  })

  it('无吸附点或无法换算坐标时仍限制到可用范围', () => {
    expect(snapOffset(-10, [], 100, 1, 200)).toBe(0)
    expect(snapOffset(220, [], 100, 1, 200)).toBe(200)
    expect(snapOffset(25, [40], 100, 0, 200)).toBe(25)
    expect(snapOffset(25, [40], Number.NaN, 1, 200)).toBe(25)
    expect(snapOffset(25, [40], 100, 1, 0)).toBe(0)
    expect(snapOffset(Number.NaN, [40], 100, 1, 200)).toBe(0)
    expect(snapOffset(Infinity, [], 100, 1, 200)).toBe(200)
    expect(snapZoomFactor(Infinity, [], 1, 3)).toBe(3)
    expect(snapZoomFactor(5, [], 1, 3)).toBe(3)
    expect(snapZoomFactor(Number.NaN, [2.5], 2, 3)).toBe(2)
    expect(snapZoomFactor(4, [], 2, 1)).toBe(1)
  })
})
