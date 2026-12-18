/**
 * WinUI Gallery v3.1.0 → microsoft-ui-xaml winui3/release/2.7.1-experimental（b237d09）
 * src/controls/dev/ScrollPresenter/
 * - ScrollPresenterPrimitives.idl：固定点、重复点与滚动对齐方式。
 * - SnapPoint.cpp：OnUpdateViewport、Influence、ImpulseInfluence、Evaluate、CreateRestingPointExpression。
 * - ScrollPresenter.cpp：ComputeValueAfterSnapPoints 取排序后首个命中的适用区间。
 *
 * Web 只描述公有的强制吸附点。重复区间可以首尾相接，内部不应再放吸附点。
 * 对不合法的单项忽略处理，避免异常打断输入。数值简写代表固定点。
 */
import { HALF, INITIAL_ZOOM_FACTOR, MIN_OFFSET } from './constants'

interface RepeatedPoint {
  /** 等差数列中的一个点，须位于 [start, end] 内。 */
  offset: number
  interval: number
  start: number
  end: number
}

interface Alignment {
  alignment?: 'near' | 'center' | 'far'
}

export type ScrollSnapPoint = number | ({ value: number } & Alignment) | (RepeatedPoint & Alignment)
export type ZoomSnapPoint = number | { value: number } | RepeatedPoint

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

// 十进制步长（如缩放 0.1）在计算边界与半步时可能产生几个浮点尾差。
// 上限取 SnapPoint.h 的 s_equalityEpsilon，避免大坐标下把两个相邻点误判为相等。
const close = (a: number, b: number): boolean =>
  Math.abs(a - b) <= Math.min(1e-5, Number.EPSILON * 8 * Math.max(1, Math.abs(a), Math.abs(b)))

/** 只求目标两侧的相邻项，与区间包含的点数无关。半步取较小值。 */
function snapRepeated(value: number, point: RepeatedPoint): number {
  const { offset, interval, start, end } = point
  const steps = Math.floor((value - offset) / interval)
  const lower = offset + steps * interval
  const upper = offset + (steps + 1) * interval
  if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
    return value
  }
  // offset 未必等于 start。首尾不齐整时只允许落在区间内的实例上。
  const midpoint = lower + interval * HALF
  const chooseLower =
    (upper > end && !close(upper, end)) ||
    ((lower >= start || close(lower, start)) && (value <= midpoint || close(value, midpoint)))
  const result = clamp(chooseLower ? lower : upper, start, end)
  // 已在吸附点上时保留原值，避免 1.2 → 1.2000000000000002 触发额外缩放。
  return close(result, value) ? value : result
}

interface SnapContext {
  viewport: number
  zoom: number
  min: number
  max: number
  from: number | undefined
}

/** 流式转换到同一坐标系，不排序、不展开序列，也不改动调用方的数组。 */
function* actualPoints(
  points: readonly ScrollSnapPoint[],
  { viewport, zoom }: SnapContext,
): Generator<number | RepeatedPoint> {
  for (const point of points) {
    if (typeof point !== 'number' && (!point || typeof point !== 'object')) {
      continue
    }
    const alignment = typeof point === 'number' ? undefined : point.alignment
    if (alignment !== undefined && !['near', 'center', 'far'].includes(alignment)) {
      continue
    }
    const shift = alignment === 'far' ? viewport : alignment === 'center' ? viewport * HALF : 0
    if (typeof point === 'number' || 'value' in point) {
      const raw = typeof point === 'number' ? point : point.value
      if (!Number.isFinite(raw)) {
        continue
      }
      const actual = raw * zoom - shift
      if (Number.isFinite(actual)) {
        yield actual
      }
      continue
    }
    const { start, end, offset, interval } = point
    if (
      ![start, end, offset, interval].every(Number.isFinite) ||
      start >= end ||
      offset < start ||
      offset > end ||
      interval <= 0
    ) {
      continue
    }
    const from = start * zoom - shift
    const to = end * zoom - shift
    const step = interval * zoom
    if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isFinite(step) || step <= 0) {
      continue
    }
    yield { start: from, end: to, offset: offset * zoom - shift, interval: step }
  }
}

function nearest(value: number, points: Iterable<number | RepeatedPoint>): number {
  let lower = -Infinity
  let upper = Infinity
  let previousEnd = -Infinity
  let nextStart = Infinity
  let active: RepeatedPoint | undefined = undefined

  for (const point of points) {
    if (typeof point === 'number') {
      if (point <= value) {
        lower = Math.max(lower, point)
      } else {
        upper = Math.min(upper, point)
      }
    } else if (value > point.end && !close(value, point.end)) {
      previousEnd = Math.max(previousEnd, point.end)
    } else if (value < point.start && !close(value, point.start)) {
      nextStart = Math.min(nextStart, point.start)
    } else if (!active || point.start < active.start) {
      active = point
    }
  }

  // 固定点的吸引区在相邻重复区间处截止。两个重复区间之间可以留有自由滚动的空隙。
  if (lower < previousEnd) {
    lower = -Infinity
  }
  if (upper > nextStart) {
    upper = Infinity
  }
  if (active) {
    // 两个闭区间共享端点时，左边的区间先匹配（含起点前的固定点）。
    if (lower !== -Infinity && close(value, active.start)) {
      return lower
    }
    return snapRepeated(value, active)
  }
  if (lower === -Infinity) {
    return upper === Infinity ? value : upper
  }
  if (upper === Infinity) {
    return lower
  }
  const midpoint = lower * HALF + upper * HALF
  return value <= midpoint || close(value, midpoint) ? lower : upper
}

/** 对照 CreateRestingPointExpression 的 impulse 分支，只跳过起点处的那一项。 */
function adjacent(point: RepeatedPoint, from: number, direction: number): number | undefined {
  const { start, end, interval } = point
  const near = snapRepeated(clamp(from, start, end), point)
  if ((near - from) * direction > 0 && !close(near, from)) {
    return near
  }
  const next = near + direction * interval
  if ((next < start && !close(next, start)) || (next > end && !close(next, end))) {
    return undefined
  }
  return clamp(next, start, end)
}

function snap(value: number, points: readonly ScrollSnapPoint[], options: SnapContext): number {
  const { from, min, max } = options
  if (points.length === 0) {
    return clamp(value, min, max)
  }
  const target = clamp(nearest(value, actualPoints(points, options)), min, max)
  if (from === undefined || !Number.isFinite(from) || close(value, from)) {
    return target
  }
  const direction = Math.sign(value - from)
  // BringIntoView 等操作可能让起点偏离网格。短步输入若被吸回原地或反向，
  // 则寻找前方邻点。已向目标方向推进时保留原结果，包括跨多点和自由区间。
  if ((target - from) * direction > 0 && !close(target, from)) {
    return target
  }
  let next: number | undefined = undefined
  for (const point of actualPoints(points, options)) {
    const candidate = typeof point === 'number' ? point : adjacent(point, from, direction)
    if (candidate === undefined || close(candidate, from) || (candidate - from) * direction <= 0) {
      continue
    }
    if (next === undefined || (candidate - next) * direction < 0) {
      next = candidate
    }
  }
  return clamp(next ?? target, min, max)
}

/** value、viewport 与 maxOffset 均为视口像素；点的内容坐标先缩放，再按视口对齐。 */
// oxlint-disable-next-line max-params -- 与 ScrollView 两个滚动轴的偏移、视口、缩放和边界一一对应。
export function snapOffset(
  value: number,
  points: readonly ScrollSnapPoint[],
  viewport: number,
  zoom: number,
  maxOffset: number,
  from?: number,
): number {
  if (!Number.isFinite(maxOffset) || maxOffset <= 0 || Number.isNaN(value)) {
    return MIN_OFFSET
  }
  const valid =
    Number.isFinite(value) &&
    Number.isFinite(viewport) &&
    viewport >= 0 &&
    Number.isFinite(zoom) &&
    zoom > 0
  return valid
    ? snap(value, points, { viewport, zoom, min: MIN_OFFSET, max: maxOffset, from })
    : clamp(value, MIN_OFFSET, maxOffset)
}

/** 缩放吸附点已经是倍率，无需平移和缩放。 */
// oxlint-disable-next-line max-params -- 与 ScrollView 的 minZoomFactor / maxZoomFactor 对应。
export function snapZoomFactor(
  value: number,
  points: readonly ZoomSnapPoint[],
  min: number,
  max: number,
  from?: number,
): number {
  if (!Number.isFinite(min) || min <= 0 || !Number.isFinite(max) || max < min) {
    return INITIAL_ZOOM_FACTOR
  }
  if (!Number.isFinite(value)) {
    return clamp(Number.isNaN(value) ? INITIAL_ZOOM_FACTOR : value, min, max)
  }
  return snap(value, points, { viewport: 0, zoom: 1, min, max, from })
}
