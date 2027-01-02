// src/features/profile/document/sem.ts
var distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
var positive = (n) => n !== void 0 && Number.isFinite(n) && n > 0;
var inside = (r, p) => p.x >= 0 && p.y >= 0 && p.x < Number(r.pixelWidth) && p.y < Number(r.pixelHeight);
function transform(r) {
  const w = Number(r.pixelWidth), h = Number(r.pixelHeight);
  const scale = Math.min(r.w / w, r.h / h);
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const c = Math.cos(r.rotation * Math.PI / 180), s = Math.sin(r.rotation * Math.PI / 180);
  return {
    scale,
    reliable: !r.distorted && positive(scale) && Math.abs(r.w / w - r.h / h) < scale * 1e-6 && [cx, cy, c, s].every(Number.isFinite),
    board(p) {
      const x = (p.x - w / 2) * scale, y = (p.y - h / 2) * scale;
      return { x: cx + c * x - s * y, y: cy + s * x + c * y };
    },
    source(p) {
      const x = p.x - cx, y = p.y - cy;
      return { x: w / 2 + (c * x + s * y) / scale, y: h / 2 + (c * y - s * x) / scale };
    }
  };
}
function calibrate(r, points, length, unit, revision) {
  const t = transform(r);
  if (!t.reliable || !r.imageId || !points.every((p) => inside(r, p)) || !positive(length)) return;
  const sourcePxPerUm = distance(...points) / (unit === "nm" ? length / 1e3 : length);
  const pxPerUm = sourcePxPerUm * t.scale;
  if (positive(sourcePxPerUm) && positive(pxPerUm)) {
    return { points, length, unit, revision, imageId: r.imageId, sourcePxPerUm, pxPerUm };
  }
}
function formatPreciseNumber(n) {
  const abs = Math.abs(n);
  if (abs === 0) return "0";
  if (abs < 0.01) return String(Number(n.toPrecision(6)));
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(4)));
}

// node_modules/clipper2-ts/dist/Core.js
var ClipType;
(function(ClipType2) {
  ClipType2[ClipType2["NoClip"] = 0] = "NoClip";
  ClipType2[ClipType2["Intersection"] = 1] = "Intersection";
  ClipType2[ClipType2["Union"] = 2] = "Union";
  ClipType2[ClipType2["Difference"] = 3] = "Difference";
  ClipType2[ClipType2["Xor"] = 4] = "Xor";
})(ClipType || (ClipType = {}));
var PathType;
(function(PathType2) {
  PathType2[PathType2["Subject"] = 0] = "Subject";
  PathType2[PathType2["Clip"] = 1] = "Clip";
})(PathType || (PathType = {}));
var FillRule;
(function(FillRule2) {
  FillRule2[FillRule2["EvenOdd"] = 0] = "EvenOdd";
  FillRule2[FillRule2["NonZero"] = 1] = "NonZero";
  FillRule2[FillRule2["Positive"] = 2] = "Positive";
  FillRule2[FillRule2["Negative"] = 3] = "Negative";
})(FillRule || (FillRule = {}));
var PointInPolygonResult;
(function(PointInPolygonResult2) {
  PointInPolygonResult2[PointInPolygonResult2["IsOn"] = 0] = "IsOn";
  PointInPolygonResult2[PointInPolygonResult2["IsInside"] = 1] = "IsInside";
  PointInPolygonResult2[PointInPolygonResult2["IsOutside"] = 2] = "IsOutside";
})(PointInPolygonResult || (PointInPolygonResult = {}));
var maxSafeInteger = Number.MAX_SAFE_INTEGER;
var maxDeltaForSafeProduct = Math.floor(Math.sqrt(maxSafeInteger));
function productError(a, b, p) {
  let t = 134217729 * a;
  const ah = t - (t - a), al = a - ah;
  t = 134217729 * b;
  const bh = t - (t - b), bl = b - bh;
  return al * bl - (p - ah * bh - al * bh - ah * bl);
}
function safeMultiplyDifference(a, b, c, d) {
  if (Math.abs(a) < 67108864 && Math.abs(b) < 67108864 && Math.abs(c) < 67108864 && Math.abs(d) < 67108864) {
    return a * b - c * d;
  }
  const p = a * b, q = c * d;
  const s = p - q;
  const bv = p - s;
  const sErr = p - (s + bv) + (bv - q);
  return s + (sErr + (productError(a, b, p) - productError(c, d, q)));
}
function safeMultiplySum(a, b, c, d) {
  if (Math.abs(a) < 67108864 && Math.abs(b) < 67108864 && Math.abs(c) < 67108864 && Math.abs(d) < 67108864) {
    return a * b + c * d;
  }
  const p = a * b, q = c * d;
  const s = p + q;
  const bv = s - p;
  const sErr = p - (s - bv) + (q - bv);
  return s + (sErr + (productError(a, b, p) + productError(c, d, q)));
}
var B0 = BigInt(0);
var B2 = BigInt(2);
var B4 = BigInt(4);
var B64 = BigInt(64);
var UINT64_MASK = BigInt("0xFFFFFFFFFFFFFFFF");
var IC_MaxInt64 = BigInt("9223372036854775807");
var IC_MaxCoord = Number(IC_MaxInt64 / B4);
var IC_Invalid64 = Number(IC_MaxInt64);
var IC_floatingPointTolerance = 1e-12;
var IC_defaultMinimumEdgeLength = 0.1;
var IC_maxCoordForSafeAreaProduct = Math.floor(maxDeltaForSafeProduct / 2);
var IC_maxCoordForSafeCrossSq = Math.floor(Math.sqrt(Math.sqrt(maxSafeInteger / 4)));
var IC_maxArcSteps = 4194304;
function maxSafeCoordinateForScale(scale) {
  if (!Number.isFinite(scale)) {
    throw new RangeError("Scale must be a finite number");
  }
  const absScale = Math.abs(scale);
  if (absScale === 0)
    return Number.POSITIVE_INFINITY;
  return maxSafeInteger / absScale;
}
function checkSafeScaleValue(value, maxAbs, context) {
  if (!Number.isFinite(value) || Math.abs(value) > maxAbs) {
    throw new RangeError(`Scaled coordinate exceeds Number.MAX_SAFE_INTEGER in ${context}`);
  }
}
function ensureSafeInteger(value, context) {
  if (!Number.isFinite(value) || Math.abs(value) > maxSafeInteger) {
    throw new RangeError(`Coordinate exceeds Number.MAX_SAFE_INTEGER in ${context}`);
  }
}
function crossProduct(pt1, pt2, pt3) {
  const a = pt2.x - pt1.x;
  const b = pt3.y - pt2.y;
  const c = pt2.y - pt1.y;
  const d = pt3.x - pt2.x;
  if (Math.abs(a) < maxDeltaForSafeProduct && Math.abs(b) < maxDeltaForSafeProduct && Math.abs(c) < maxDeltaForSafeProduct && Math.abs(d) < maxDeltaForSafeProduct) {
    return a * b - c * d;
  }
  return safeMultiplyDifference(a, b, c, d);
}
function crossProductSign(pt1, pt2, pt3) {
  const a = pt2.x - pt1.x;
  const b = pt3.y - pt2.y;
  const c = pt2.y - pt1.y;
  const d = pt3.x - pt2.x;
  if (Math.abs(a) < maxDeltaForSafeProduct && Math.abs(b) < maxDeltaForSafeProduct && Math.abs(c) < maxDeltaForSafeProduct && Math.abs(d) < maxDeltaForSafeProduct) {
    const prod1 = a * b;
    const prod2 = c * d;
    return prod1 > prod2 ? 1 : prod1 < prod2 ? -1 : 0;
  }
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(c) || !Number.isSafeInteger(d)) {
    if (haveSafeCoords(pt1, pt2, pt3))
      return crossProductSignBig(pt1, pt2, pt3);
    const prod1 = a * b;
    const prod2 = c * d;
    return prod1 > prod2 ? 1 : prod1 < prod2 ? -1 : 0;
  }
  const bigProd1 = BigInt(a) * BigInt(b);
  const bigProd2 = BigInt(c) * BigInt(d);
  if (bigProd1 === bigProd2)
    return 0;
  return bigProd1 > bigProd2 ? 1 : -1;
}
function haveSafeCoords(pt1, pt2, pt3) {
  return Number.isSafeInteger(pt1.x) && Number.isSafeInteger(pt1.y) && Number.isSafeInteger(pt2.x) && Number.isSafeInteger(pt2.y) && Number.isSafeInteger(pt3.x) && Number.isSafeInteger(pt3.y);
}
function crossProductSignBig(pt1, pt2, pt3) {
  const x2 = BigInt(pt2.x), y2 = BigInt(pt2.y);
  const prod1 = (x2 - BigInt(pt1.x)) * (BigInt(pt3.y) - y2);
  const prod2 = (y2 - BigInt(pt1.y)) * (BigInt(pt3.x) - x2);
  return prod1 > prod2 ? 1 : prod1 < prod2 ? -1 : 0;
}
function checkPrecision(precision) {
  if (precision < -8 || precision > 8) {
    throw new Error("Error: Precision is out of range.");
  }
}
function isAlmostZero(value) {
  return Math.abs(value) <= IC_floatingPointTolerance;
}
function triSign(x) {
  return x < 0 ? -1 : x > 0 ? 1 : 0;
}
function multiplyUInt64(a, b) {
  const aBig = BigInt(a);
  const bBig = BigInt(b);
  const res = aBig * bBig;
  return {
    lo64: res & UINT64_MASK,
    hi64: res >> B64
  };
}
function productsAreEqual(a, b, c, d) {
  const absA = Math.abs(a);
  const absB = Math.abs(b);
  const absC = Math.abs(c);
  const absD = Math.abs(d);
  if (absA < maxDeltaForSafeProduct && absB < maxDeltaForSafeProduct && absC < maxDeltaForSafeProduct && absD < maxDeltaForSafeProduct) {
    return a * b === c * d;
  }
  const signAb = (a < 0 ? -1 : a > 0 ? 1 : 0) * (b < 0 ? -1 : b > 0 ? 1 : 0);
  const signCd = (c < 0 ? -1 : c > 0 ? 1 : 0) * (d < 0 ? -1 : d > 0 ? 1 : 0);
  if (signAb !== signCd)
    return false;
  if (signAb === 0)
    return true;
  if (!Number.isSafeInteger(absA) || !Number.isSafeInteger(absB) || !Number.isSafeInteger(absC) || !Number.isSafeInteger(absD)) {
    return a * b === c * d;
  }
  const bigA = BigInt(absA);
  const bigB = BigInt(absB);
  const bigC = BigInt(absC);
  const bigD = BigInt(absD);
  return bigA * bigB === bigC * bigD;
}
function isCollinear(pt1, sharedPt, pt2) {
  const a = sharedPt.x - pt1.x;
  const b = pt2.y - sharedPt.y;
  const c = sharedPt.y - pt1.y;
  const d = pt2.x - sharedPt.x;
  if (Math.abs(a) < maxDeltaForSafeProduct && Math.abs(b) < maxDeltaForSafeProduct && Math.abs(c) < maxDeltaForSafeProduct && Math.abs(d) < maxDeltaForSafeProduct) {
    return a * b === c * d;
  }
  return isCollinearLarge(pt1, sharedPt, pt2, a, b, c, d);
}
function isCollinearLarge(pt1, sharedPt, pt2, a, b, c, d) {
  if ((!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(c) || !Number.isSafeInteger(d)) && haveSafeCoords(pt1, sharedPt, pt2)) {
    return crossProductSignBig(pt1, sharedPt, pt2) === 0;
  }
  return productsAreEqual(a, b, c, d);
}
function dotProduct(pt1, pt2, pt3) {
  const a = pt2.x - pt1.x;
  const b = pt3.x - pt2.x;
  const c = pt2.y - pt1.y;
  const d = pt3.y - pt2.y;
  if (Math.abs(a) < maxDeltaForSafeProduct && Math.abs(b) < maxDeltaForSafeProduct && Math.abs(c) < maxDeltaForSafeProduct && Math.abs(d) < maxDeltaForSafeProduct) {
    return a * b + c * d;
  }
  return safeMultiplySum(a, b, c, d);
}
function dotProductSign(pt1, pt2, pt3) {
  const a = pt2.x - pt1.x;
  const b = pt3.x - pt2.x;
  const c = pt2.y - pt1.y;
  const d = pt3.y - pt2.y;
  if (Math.abs(a) < maxDeltaForSafeProduct && Math.abs(b) < maxDeltaForSafeProduct && Math.abs(c) < maxDeltaForSafeProduct && Math.abs(d) < maxDeltaForSafeProduct) {
    const sum = a * b + c * d;
    return sum > 0 ? 1 : sum < 0 ? -1 : 0;
  }
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(c) || !Number.isSafeInteger(d)) {
    const sum = a * b + c * d;
    return sum > 0 ? 1 : sum < 0 ? -1 : 0;
  }
  const bigSum = BigInt(a) * BigInt(b) + BigInt(c) * BigInt(d);
  if (bigSum === B0)
    return 0;
  return bigSum > B0 ? 1 : -1;
}
function icArea(path) {
  const cnt = path.length;
  if (cnt < 3)
    return 0;
  let allSmall = true;
  for (let i = 0; i < cnt && allSmall; i++) {
    const pt = path[i];
    if (Math.abs(pt.x) >= IC_maxCoordForSafeAreaProduct || Math.abs(pt.y) >= IC_maxCoordForSafeAreaProduct) {
      allSmall = false;
    }
  }
  let prevPt = path[cnt - 1];
  if (allSmall) {
    let total = 0;
    for (const pt of path) {
      total += (prevPt.y + pt.y) * (prevPt.x - pt.x);
      prevPt = pt;
    }
    return total * 0.5;
  }
  let totalBig = B0;
  for (const pt of path) {
    const sum = prevPt.y + pt.y;
    const diff = prevPt.x - pt.x;
    if (Number.isSafeInteger(sum) && Number.isSafeInteger(diff)) {
      totalBig += BigInt(sum) * BigInt(diff);
    } else if (Number.isSafeInteger(prevPt.y) && Number.isSafeInteger(pt.y) && Number.isSafeInteger(prevPt.x) && Number.isSafeInteger(pt.x)) {
      const sumBig = BigInt(prevPt.y) + BigInt(pt.y);
      const diffBig = BigInt(prevPt.x) - BigInt(pt.x);
      totalBig += sumBig * diffBig;
    } else {
      totalBig += BigInt(Math.round(sum * diff));
    }
    prevPt = pt;
  }
  return Number(totalBig) * 0.5;
}
function crossProductD(vec1, vec2) {
  return vec1.y * vec2.x - vec2.y * vec1.x;
}
function dotProductD(vec1, vec2) {
  return vec1.x * vec2.x + vec1.y * vec2.y;
}
function roundToEven(value) {
  let r = Math.floor(value + 0.5);
  const d = r - value;
  if (d > 0.5 || d === 0.5 && (r & 1) !== 0)
    r -= 1;
  return r;
}
function roundAwayFromZero(value) {
  return value > 0 ? Math.round(value) : -Math.round(-value) + 0;
}
function checkCastInt64(val) {
  if (val >= IC_MaxCoord || val <= -IC_MaxCoord)
    return IC_Invalid64;
  return Math.round(val);
}
function getLineIntersectPt(seg1a, seg1b, seg2a, seg2b) {
  let ln1a = seg1a, ln1b = seg1b, ln2a = seg2a, ln2b = seg2b;
  if (seg1b.y > seg1a.y || seg1b.y === seg1a.y && seg1b.x < seg1a.x) {
    ln1a = seg1b;
    ln1b = seg1a;
  }
  if (seg2b.y > seg2a.y || seg2b.y === seg2a.y && seg2b.x < seg2a.x) {
    ln2a = seg2b;
    ln2b = seg2a;
  }
  const dy1 = ln1b.y - ln1a.y;
  const dx1 = ln1b.x - ln1a.x;
  const dy2 = ln2b.y - ln2a.y;
  const dx2 = ln2b.x - ln2a.x;
  const det = safeMultiplyDifference(dy1, dx2, dy2, dx1);
  if (det === 0) {
    return null;
  }
  const t = safeMultiplyDifference(ln1a.x - ln2a.x, dy2, ln1a.y - ln2a.y, dx2) / det;
  if (t <= 0) {
    return { x: ln1a.x, y: ln1a.y, z: ln1a.z || 0 };
  } else if (t >= 1) {
    return { x: ln1b.x, y: ln1b.y, z: ln1b.z || 0 };
  } else {
    return {
      x: roundToEven(ln1a.x + t * dx1) + 0,
      y: roundToEven(ln1a.y + t * dy1) + 0,
      z: 0
    };
  }
}
function getLineIntersectPtD(ln1a, ln1b, ln2a, ln2b) {
  const dy1 = ln1b.y - ln1a.y;
  const dx1 = ln1b.x - ln1a.x;
  const dy2 = ln2b.y - ln2a.y;
  const dx2 = ln2b.x - ln2a.x;
  const det = dy1 * dx2 - dy2 * dx1;
  if (det === 0) {
    return { success: false, ip: { x: 0, y: 0, z: 0 } };
  }
  const t = ((ln1a.x - ln2a.x) * dy2 - (ln1a.y - ln2a.y) * dx2) / det;
  let ip;
  if (t <= 0) {
    ip = { ...ln1a, z: 0 };
  } else if (t >= 1) {
    ip = { ...ln1b, z: 0 };
  } else {
    ip = {
      x: ln1a.x + t * dx1,
      y: ln1a.y + t * dy1,
      z: 0
    };
  }
  return { success: true, ip };
}
function segsIntersect(seg1a, seg1b, seg2a, seg2b, inclusive = false) {
  if (!inclusive) {
    const s1 = crossProductSign(seg1a, seg2a, seg2b);
    const s2 = crossProductSign(seg1b, seg2a, seg2b);
    const s3 = crossProductSign(seg2a, seg1a, seg1b);
    const s4 = crossProductSign(seg2b, seg1a, seg1b);
    return s1 !== 0 && s2 !== 0 && s1 !== s2 && (s3 !== 0 && s4 !== 0 && s3 !== s4);
  }
  const res1 = crossProductSign(seg1a, seg2a, seg2b);
  const res2 = crossProductSign(seg1b, seg2a, seg2b);
  if (res1 !== 0 && res1 === res2)
    return false;
  const res3 = crossProductSign(seg2a, seg1a, seg1b);
  const res4 = crossProductSign(seg2b, seg1a, seg1b);
  if (res3 !== 0 && res3 === res4)
    return false;
  return res1 !== 0 || res2 !== 0 || res3 !== 0 || res4 !== 0;
}
function icGetBounds(path) {
  if (path.length === 0)
    return { left: 0, top: 0, right: 0, bottom: 0 };
  const result = {
    left: Number.MAX_SAFE_INTEGER,
    top: Number.MAX_SAFE_INTEGER,
    right: Number.MIN_SAFE_INTEGER,
    bottom: Number.MIN_SAFE_INTEGER
  };
  for (const pt of path) {
    if (pt.x < result.left)
      result.left = pt.x;
    if (pt.x > result.right)
      result.right = pt.x;
    if (pt.y < result.top)
      result.top = pt.y;
    if (pt.y > result.bottom)
      result.bottom = pt.y;
  }
  return result.left === Number.MAX_SAFE_INTEGER ? { left: 0, top: 0, right: 0, bottom: 0 } : result;
}
function getClosestPtOnSegment(offPt, seg1, seg2) {
  if (seg1.x === seg2.x && seg1.y === seg2.y)
    return { x: seg1.x, y: seg1.y, z: 0 };
  const dx = seg2.x - seg1.x;
  const dy = seg2.y - seg1.y;
  const q = safeMultiplySum(offPt.x - seg1.x, dx, offPt.y - seg1.y, dy) / safeMultiplySum(dx, dx, dy, dy);
  const qClamped = q < 0 ? 0 : q > 1 ? 1 : q;
  return {
    // the offset is rounded half to even and then added, as in C++
    x: seg1.x + roundToEven(qClamped * dx),
    y: seg1.y + roundToEven(qClamped * dy),
    z: 0
  };
}
function icPointInPolygon(pt, polygon) {
  const len = polygon.length;
  let start = 0;
  if (len < 3)
    return PointInPolygonResult.IsOutside;
  while (start < len && polygon[start].y === pt.y)
    start++;
  if (start === len)
    return PointInPolygonResult.IsOutside;
  let isAbove = polygon[start].y < pt.y;
  const startingAbove = isAbove;
  let val = 0;
  let i = start + 1;
  let end = len;
  while (true) {
    if (i === end) {
      if (end === 0 || start === 0)
        break;
      end = start;
      i = 0;
    }
    if (isAbove) {
      while (i < end && polygon[i].y < pt.y)
        i++;
    } else {
      while (i < end && polygon[i].y > pt.y)
        i++;
    }
    if (i === end)
      continue;
    const curr = polygon[i];
    const prev = i > 0 ? polygon[i - 1] : polygon[len - 1];
    if (curr.y === pt.y) {
      if (curr.x === pt.x || curr.y === prev.y && pt.x < prev.x !== pt.x < curr.x) {
        return PointInPolygonResult.IsOn;
      }
      i++;
      if (i === start)
        break;
      continue;
    }
    if (pt.x < curr.x && pt.x < prev.x) {
    } else if (pt.x > prev.x && pt.x > curr.x) {
      val = 1 - val;
    } else {
      const cps2 = crossProductSign(prev, curr, pt);
      if (cps2 === 0)
        return PointInPolygonResult.IsOn;
      if (cps2 < 0 === isAbove)
        val = 1 - val;
    }
    isAbove = !isAbove;
    i++;
  }
  if (isAbove === startingAbove) {
    return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
  }
  if (i === len)
    i = 0;
  const cps = i === 0 ? crossProductSign(polygon[len - 1], polygon[0], pt) : crossProductSign(polygon[i - 1], polygon[i], pt);
  if (cps === 0)
    return PointInPolygonResult.IsOn;
  if (cps < 0 === isAbove)
    val = 1 - val;
  return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
}
var maxMidpointSpan = maxSafeInteger / 4;
function pointInPolygon2x(px, py, polygon, ox = 0, oy = 0) {
  const len = polygon.length;
  let start = 0;
  if (len < 3)
    return PointInPolygonResult.IsOutside;
  while (start < len && (polygon[start].y - oy) * 2 === py)
    start++;
  if (start === len)
    return PointInPolygonResult.IsOutside;
  let isAbove = (polygon[start].y - oy) * 2 < py;
  const startingAbove = isAbove;
  let val = 0;
  let i = start + 1;
  let end = len;
  while (true) {
    if (i === end) {
      if (end === 0 || start === 0)
        break;
      end = start;
      i = 0;
    }
    if (isAbove) {
      while (i < end && (polygon[i].y - oy) * 2 < py)
        i++;
    } else {
      while (i < end && (polygon[i].y - oy) * 2 > py)
        i++;
    }
    if (i === end)
      continue;
    const curr = polygon[i];
    const prev = i > 0 ? polygon[i - 1] : polygon[len - 1];
    const currX = (curr.x - ox) * 2, currY = (curr.y - oy) * 2;
    const prevX = (prev.x - ox) * 2;
    if (currY === py) {
      if (currX === px || curr.y === prev.y && px < prevX !== px < currX) {
        return PointInPolygonResult.IsOn;
      }
      i++;
      if (i === start)
        break;
      continue;
    }
    if (px < currX && px < prevX) {
    } else if (px > prevX && px > currX) {
      val = 1 - val;
    } else {
      const cps2 = crossProductSign2x(prev, curr, px, py, ox, oy);
      if (cps2 === 0)
        return PointInPolygonResult.IsOn;
      if (cps2 < 0 === isAbove)
        val = 1 - val;
    }
    isAbove = !isAbove;
    i++;
  }
  if (isAbove === startingAbove) {
    return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
  }
  if (i === len)
    i = 0;
  const cps = i === 0 ? crossProductSign2x(polygon[len - 1], polygon[0], px, py, ox, oy) : crossProductSign2x(polygon[i - 1], polygon[i], px, py, ox, oy);
  if (cps === 0)
    return PointInPolygonResult.IsOn;
  if (cps < 0 === isAbove)
    val = 1 - val;
  return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
}
function crossProductSign2x(pt1, pt2, px, py, ox, oy) {
  const x2 = pt2.x - ox, y2 = pt2.y - oy;
  return crossProductSign({ x: pt1.x - ox, y: pt1.y - oy }, { x: x2, y: y2 }, { x: px - x2, y: py - y2 });
}
function path2ContainsPath1(path1, path2) {
  let pip = PointInPolygonResult.IsOn;
  for (const pt of path1) {
    switch (icPointInPolygon(pt, path2)) {
      case PointInPolygonResult.IsOutside:
        if (pip === PointInPolygonResult.IsOutside)
          return false;
        pip = PointInPolygonResult.IsOutside;
        break;
      case PointInPolygonResult.IsInside:
        if (pip === PointInPolygonResult.IsInside)
          return true;
        pip = PointInPolygonResult.IsInside;
        break;
      default:
        break;
    }
  }
  const mp = icGetBounds(path1);
  const b2 = icGetBounds(path2);
  const ox = mp.left, oy = mp.top;
  if (Number.isSafeInteger(ox) && Number.isSafeInteger(oy) && Number.isSafeInteger(mp.right) && Number.isSafeInteger(mp.bottom) && Number.isSafeInteger(b2.left) && Number.isSafeInteger(b2.right) && Number.isSafeInteger(b2.top) && Number.isSafeInteger(b2.bottom) && mp.right - ox <= maxMidpointSpan && mp.bottom - oy <= maxMidpointSpan && Math.abs(b2.left - ox) <= maxMidpointSpan && Math.abs(b2.right - ox) <= maxMidpointSpan && Math.abs(b2.top - oy) <= maxMidpointSpan && Math.abs(b2.bottom - oy) <= maxMidpointSpan) {
    const needTwo = pip !== PointInPolygonResult.IsOn;
    let mid = PointInPolygonResult.IsOn;
    for (let i = 0, j = path1.length - 1; i < path1.length; j = i++) {
      const r = pointInPolygon2x(path1[j].x - ox + (path1[i].x - ox), path1[j].y - oy + (path1[i].y - oy), path2, ox, oy);
      if (r === PointInPolygonResult.IsOn)
        continue;
      if (!needTwo || r === mid)
        return r === PointInPolygonResult.IsInside;
      mid = r;
    }
    if (needTwo && (mid === PointInPolygonResult.IsOn || mid === pip)) {
      return pip === PointInPolygonResult.IsInside;
    }
  }
  let midX, midY;
  if (Number.isSafeInteger(mp.left) && Number.isSafeInteger(mp.right) && Math.abs(mp.left) + Math.abs(mp.right) > Number.MAX_SAFE_INTEGER) {
    midX = Number((BigInt(mp.left) + BigInt(mp.right)) / B2);
    midY = Number((BigInt(mp.top) + BigInt(mp.bottom)) / B2);
  } else {
    midX = Math.trunc((mp.left + mp.right) / 2);
    midY = Math.trunc((mp.top + mp.bottom) / 2);
  }
  const midPt = { x: midX, y: midY };
  return icPointInPolygon(midPt, path2) !== PointInPolygonResult.IsOutside;
}
function stripDuplicates64(path, isClosedPath) {
  const cnt = path.length;
  const result = [];
  if (cnt === 0)
    return result;
  let lastPt = path[0];
  result.push(lastPt);
  for (let i = 1; i < cnt; i++) {
    const pt = path[i];
    if (lastPt.x !== pt.x || lastPt.y !== pt.y) {
      lastPt = pt;
      result.push(lastPt);
    }
  }
  while (isClosedPath && result.length > 1 && result[result.length - 1].x === result[0].x && result[result.length - 1].y === result[0].y) {
    result.pop();
  }
  return result;
}
function ellipse64(center, radiusX, radiusY = 0, steps = 0) {
  if (radiusY <= 0)
    radiusY = radiusX;
  if (!(radiusX > 0 && Number.isFinite(radiusX) && Number.isFinite(radiusY)))
    return [];
  if (!(Math.abs(center.x) + radiusX <= maxSafeInteger && Math.abs(center.y) + radiusY <= maxSafeInteger))
    return [];
  if (steps <= 2) {
    const needed = Math.PI * Math.sqrt((radiusX + radiusY) / 2);
    if (!(needed <= IC_maxArcSteps))
      return [];
    steps = Math.trunc(needed);
    if (steps < 3)
      steps = 3;
  }
  const si = Math.sin(2 * Math.PI / steps);
  const co = Math.cos(2 * Math.PI / steps);
  let dx = co;
  let dy = si;
  const result = [{ x: roundAwayFromZero(center.x + radiusX), y: center.y }];
  for (let i = 1; i < steps; ++i) {
    result.push({
      x: roundAwayFromZero(center.x + radiusX * dx),
      y: roundAwayFromZero(center.y + radiusY * dy)
    });
    const x = dx * co - dy * si;
    dy = dy * co + dx * si;
    dx = x;
  }
  return result;
}
function scalePathDTo64(path, scale, context = "scalePath64") {
  const maxAbs = maxSafeCoordinateForScale(scale);
  const result = [];
  for (const pt of path) {
    checkSafeScaleValue(pt.x, maxAbs, context);
    checkSafeScaleValue(pt.y, maxAbs, context);
    result.push({
      x: roundAwayFromZero(pt.x * scale),
      y: roundAwayFromZero(pt.y * scale)
    });
  }
  return result;
}
var InternalClipper = {
  MaxInt64: IC_MaxInt64,
  MaxCoord: IC_MaxCoord,
  max_coord: IC_MaxCoord,
  min_coord: -IC_MaxCoord,
  Invalid64: IC_Invalid64,
  floatingPointTolerance: IC_floatingPointTolerance,
  defaultMinimumEdgeLength: IC_defaultMinimumEdgeLength,
  maxCoordForSafeAreaProduct: IC_maxCoordForSafeAreaProduct,
  maxCoordForSafeCrossSq: IC_maxCoordForSafeCrossSq,
  maxArcSteps: IC_maxArcSteps,
  maxSafeCoordinateForScale,
  checkSafeScaleValue,
  ensureSafeInteger,
  productError,
  crossProduct,
  crossProductSign,
  checkPrecision,
  isAlmostZero,
  triSign,
  multiplyUInt64,
  productsAreEqual,
  isCollinear,
  dotProduct,
  dotProductSign,
  area: icArea,
  crossProductD,
  dotProductD,
  roundToEven,
  roundAwayFromZero,
  checkCastInt64,
  getLineIntersectPt,
  getLineIntersectPtD,
  segsIntersect,
  getBounds: icGetBounds,
  getClosestPtOnSegment,
  pointInPolygon: icPointInPolygon,
  pointInPolygon2x,
  path2ContainsPath1
};
var Point64Utils = {
  create(x = 0, y = 0, z = 0) {
    return { x: roundAwayFromZero(x), y: roundAwayFromZero(y), z };
  },
  fromPointD(pt) {
    InternalClipper.ensureSafeInteger(pt.x, "Point64Utils.fromPointD");
    InternalClipper.ensureSafeInteger(pt.y, "Point64Utils.fromPointD");
    return { x: roundAwayFromZero(pt.x), y: roundAwayFromZero(pt.y), z: pt.z || 0 };
  },
  scale(pt, scale) {
    return {
      x: roundAwayFromZero(pt.x * scale),
      y: roundAwayFromZero(pt.y * scale),
      z: pt.z || 0
    };
  },
  equals(a, b) {
    return a.x === b.x && a.y === b.y;
  },
  add(a, b) {
    if (Number.isSafeInteger(a.x) && Number.isSafeInteger(b.x) && Number.isSafeInteger(a.y) && Number.isSafeInteger(b.y)) {
      const sumX = a.x + b.x;
      const sumY = a.y + b.y;
      if (Number.isSafeInteger(sumX) && Number.isSafeInteger(sumY)) {
        return { x: sumX, y: sumY, z: 0 };
      }
      return {
        x: Number(BigInt(a.x) + BigInt(b.x)),
        y: Number(BigInt(a.y) + BigInt(b.y)),
        z: 0
      };
    }
    return { x: a.x + b.x, y: a.y + b.y, z: 0 };
  },
  subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: 0 };
  },
  toString(pt) {
    if (pt.z !== void 0 && pt.z !== 0) {
      return `${pt.x},${pt.y},${pt.z} `;
    }
    return `${pt.x},${pt.y} `;
  }
};
var PointDUtils = {
  create(x = 0, y = 0, z = 0) {
    return { x, y, z };
  },
  fromPoint64(pt) {
    return { x: pt.x, y: pt.y, z: pt.z || 0 };
  },
  scale(pt, scale) {
    return { x: pt.x * scale, y: pt.y * scale, z: pt.z || 0 };
  },
  equals(a, b) {
    return InternalClipper.isAlmostZero(a.x - b.x) && InternalClipper.isAlmostZero(a.y - b.y);
  },
  negate(pt) {
    pt.x = -pt.x;
    pt.y = -pt.y;
  },
  toString(pt, precision = 2) {
    if (pt.z !== void 0 && pt.z !== 0) {
      return `${pt.x.toFixed(precision)},${pt.y.toFixed(precision)},${pt.z}`;
    }
    return `${pt.x.toFixed(precision)},${pt.y.toFixed(precision)}`;
  }
};
var Rect64Utils = {
  create(l = 0, t = 0, r = 0, b = 0) {
    return { left: l, top: t, right: r, bottom: b };
  },
  createInvalid() {
    return {
      left: Number.MAX_SAFE_INTEGER,
      top: Number.MAX_SAFE_INTEGER,
      right: Number.MIN_SAFE_INTEGER,
      bottom: Number.MIN_SAFE_INTEGER
    };
  },
  width(rect) {
    return rect.right - rect.left;
  },
  height(rect) {
    return rect.bottom - rect.top;
  },
  isEmpty(rect) {
    return rect.bottom <= rect.top || rect.right <= rect.left;
  },
  isValid(rect) {
    return rect.left < Number.MAX_SAFE_INTEGER;
  },
  midPoint(rect) {
    if (Number.isSafeInteger(rect.left) && Number.isSafeInteger(rect.right) && Math.abs(rect.left) + Math.abs(rect.right) > Number.MAX_SAFE_INTEGER) {
      const midX = Number((BigInt(rect.left) + BigInt(rect.right)) / B2);
      const midY = Number((BigInt(rect.top) + BigInt(rect.bottom)) / B2);
      return { x: midX, y: midY };
    }
    return {
      x: Math.trunc((rect.left + rect.right) / 2) + 0,
      y: Math.trunc((rect.top + rect.bottom) / 2) + 0
    };
  },
  contains(rect, pt) {
    return pt.x > rect.left && pt.x < rect.right && pt.y > rect.top && pt.y < rect.bottom;
  },
  containsRect(rect, rec) {
    return rec.left >= rect.left && rec.right <= rect.right && rec.top >= rect.top && rec.bottom <= rect.bottom;
  },
  intersects(rect, rec) {
    return Math.max(rect.left, rec.left) <= Math.min(rect.right, rec.right) && Math.max(rect.top, rec.top) <= Math.min(rect.bottom, rec.bottom);
  },
  asPath(rect) {
    return [
      { x: rect.left, y: rect.top, z: 0 },
      { x: rect.right, y: rect.top, z: 0 },
      { x: rect.right, y: rect.bottom, z: 0 },
      { x: rect.left, y: rect.bottom, z: 0 }
    ];
  }
};
var RectDUtils = {
  create(l = 0, t = 0, r = 0, b = 0) {
    return { left: l, top: t, right: r, bottom: b };
  },
  createInvalid() {
    return {
      left: Number.MAX_VALUE,
      top: Number.MAX_VALUE,
      right: -Number.MAX_VALUE,
      bottom: -Number.MAX_VALUE
    };
  },
  width(rect) {
    return rect.right - rect.left;
  },
  height(rect) {
    return rect.bottom - rect.top;
  },
  isEmpty(rect) {
    return rect.bottom <= rect.top || rect.right <= rect.left;
  },
  midPoint(rect) {
    return {
      x: (rect.left + rect.right) / 2,
      y: (rect.top + rect.bottom) / 2
    };
  },
  contains(rect, pt) {
    return pt.x > rect.left && pt.x < rect.right && pt.y > rect.top && pt.y < rect.bottom;
  },
  containsRect(rect, rec) {
    return rec.left >= rect.left && rec.right <= rect.right && rec.top >= rect.top && rec.bottom <= rect.bottom;
  },
  intersects(rect, rec) {
    return Math.max(rect.left, rec.left) < Math.min(rect.right, rec.right) && Math.max(rect.top, rec.top) < Math.min(rect.bottom, rec.bottom);
  },
  asPath(rect) {
    return [
      { x: rect.left, y: rect.top, z: 0 },
      { x: rect.right, y: rect.top, z: 0 },
      { x: rect.right, y: rect.bottom, z: 0 },
      { x: rect.left, y: rect.bottom, z: 0 }
    ];
  }
};
var InvalidRect64 = Object.freeze(Rect64Utils.createInvalid());
var InvalidRectD = Object.freeze(RectDUtils.createInvalid());

// node_modules/clipper2-ts/dist/Engine.js
var B02 = BigInt(0);
var B1 = BigInt(1);
var B42 = BigInt(4);
var VertexFlags;
(function(VertexFlags2) {
  VertexFlags2[VertexFlags2["None"] = 0] = "None";
  VertexFlags2[VertexFlags2["OpenStart"] = 1] = "OpenStart";
  VertexFlags2[VertexFlags2["OpenEnd"] = 2] = "OpenEnd";
  VertexFlags2[VertexFlags2["LocalMax"] = 4] = "LocalMax";
  VertexFlags2[VertexFlags2["LocalMin"] = 8] = "LocalMin";
})(VertexFlags || (VertexFlags = {}));
var ScanlineHeap = class {
  data = [];
  push(value) {
    this.data.push(value);
    this.siftUp(this.data.length - 1);
  }
  peek() {
    return this.data.length === 0 ? null : this.data[0];
  }
  pop() {
    if (this.data.length === 0)
      return null;
    const max = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this.siftDown(0);
    }
    return max;
  }
  clear() {
    this.data.length = 0;
  }
  // Hole-sift: lift the value once, shift parents/children, then place.
  // Avoids temporary array allocation from destructuring swap on every step.
  siftUp(index) {
    const val = this.data[index];
    while (index > 0) {
      const parent = index - 1 >> 1;
      if (this.data[parent] >= val)
        break;
      this.data[index] = this.data[parent];
      index = parent;
    }
    this.data[index] = val;
  }
  siftDown(index) {
    const length = this.data.length;
    const val = this.data[index];
    while (true) {
      const left = (index << 1) + 1;
      if (left >= length)
        break;
      const right = left + 1;
      let child = left;
      if (right < length && this.data[right] > this.data[left])
        child = right;
      if (this.data[child] <= val)
        break;
      this.data[index] = this.data[child];
      index = child;
    }
    this.data[index] = val;
  }
};
var Vertex = class {
  pt;
  next = null;
  prev = null;
  flags;
  constructor(pt, flags2, prev) {
    this.pt = pt;
    this.flags = flags2;
    this.prev = prev;
  }
};
var LocalMinima = class {
  vertex;
  polytype;
  isOpen;
  constructor(vertex, polytype, isOpen = false) {
    this.vertex = vertex;
    this.polytype = polytype;
    this.isOpen = isOpen;
  }
  equals(other) {
    return other !== null && this.vertex === other.vertex;
  }
};
function createIntersectNode(pt, edge1, edge2) {
  return { pt, edge1, edge2 };
}
var OutPt = class {
  pt;
  next;
  prev;
  outrec;
  horz;
  constructor(pt, outrec) {
    this.pt = pt;
    this.outrec = outrec;
    this.next = this;
    this.prev = this;
    this.horz = null;
  }
};
var JoinWith;
(function(JoinWith2) {
  JoinWith2[JoinWith2["None"] = 0] = "None";
  JoinWith2[JoinWith2["Left"] = 1] = "Left";
  JoinWith2[JoinWith2["Right"] = 2] = "Right";
})(JoinWith || (JoinWith = {}));
var HorzPosition;
(function(HorzPosition2) {
  HorzPosition2[HorzPosition2["Bottom"] = 0] = "Bottom";
  HorzPosition2[HorzPosition2["Middle"] = 1] = "Middle";
  HorzPosition2[HorzPosition2["Top"] = 2] = "Top";
})(HorzPosition || (HorzPosition = {}));
var StripeIndex = class {
  // a ring with more vertices than this is worth indexing. The one figure serves PolyTree
  // nesting (as the default of pipIndexThreshold) and the offsetter.
  static defaultThreshold = 64;
  edgeA = [];
  edgeB = [];
  stripes = [];
  yMin = 0;
  stripeHeight = 1;
  stripeCount = 1;
  get edgeCount() {
    return this.edgeA.length;
  }
  get empty() {
    return this.edgeA.length === 0;
  }
  // nb: only needs to be monotonic in y, which it is even where the subtraction
  // rounds, since an edge and a point between its ends then land in stripes in order
  yToStripe(y) {
    const s = Math.trunc((y - this.yMin) / this.stripeHeight);
    if (s < 0)
      return 0;
    if (s >= this.stripeCount)
      return this.stripeCount - 1;
    return s;
  }
  build(edgeA, edgeB) {
    this.edgeA = edgeA;
    this.edgeB = edgeB;
    this.stripes = [];
    const cnt = edgeA.length;
    if (cnt === 0) {
      this.yMin = 0;
      this.stripeHeight = 1;
      this.stripeCount = 1;
      return;
    }
    let yMin = edgeA[0].y;
    let yMax = yMin;
    for (let i = 0; i < cnt; i++) {
      const ay = edgeA[i].y, by = edgeB[i].y;
      if (ay < yMin)
        yMin = ay;
      if (by < yMin)
        yMin = by;
      if (ay > yMax)
        yMax = ay;
      if (by > yMax)
        yMax = by;
    }
    this.yMin = yMin;
    if (yMax === yMin) {
      this.edgeA = [];
      this.edgeB = [];
      return;
    }
    let stripeCount = Math.trunc(Math.sqrt(cnt));
    if (stripeCount < 1)
      stripeCount = 1;
    if (stripeCount > 65536)
      stripeCount = 65536;
    this.stripeCount = stripeCount;
    this.stripeHeight = Math.max(1, Math.floor((yMax - yMin + stripeCount - 1) / stripeCount));
    let totalRefs = 0;
    for (let i = 0; i < cnt; i++) {
      const ay = edgeA[i].y, by = edgeB[i].y;
      totalRefs += this.yToStripe(ay > by ? ay : by) - this.yToStripe(ay < by ? ay : by) + 1;
    }
    if (totalRefs > cnt * 8) {
      this.edgeA = [];
      this.edgeB = [];
      return;
    }
    const stripes = new Array(stripeCount);
    for (let s = 0; s < stripeCount; s++)
      stripes[s] = [];
    for (let i = 0; i < cnt; i++) {
      const ay = edgeA[i].y, by = edgeB[i].y;
      const sMin = this.yToStripe(ay < by ? ay : by);
      const sMax = this.yToStripe(ay > by ? ay : by);
      for (let s = sMin; s <= sMax; s++)
        stripes[s].push(i);
    }
    this.stripes = stripes;
  }
  buildFromPath(path) {
    const edgeA = [];
    const edgeB = [];
    const cnt = path.length;
    if (cnt >= 3) {
      for (let i = 0, j = cnt - 1; i < cnt; j = i++) {
        if (path[j].x !== path[i].x || path[j].y !== path[i].y) {
          edgeA.push(path[j]);
          edgeB.push(path[i]);
        }
      }
    }
    this.build(edgeA, edgeB);
  }
  buildFromRing(op) {
    const edgeA = [];
    const edgeB = [];
    if (op !== null && op.next !== op && op.prev !== op.next) {
      let cur = op;
      do {
        const nxt = cur.next;
        if (cur.pt.x !== nxt.pt.x || cur.pt.y !== nxt.pt.y) {
          edgeA.push(cur.pt);
          edgeB.push(nxt.pt);
        }
        cur = nxt;
      } while (cur !== op);
    }
    this.build(edgeA, edgeB);
  }
  pointInPolygon(pt) {
    if (this.edgeA.length === 0)
      return PointInPolygonResult.IsOutside;
    const stripe = this.stripes[this.yToStripe(pt.y)];
    const edgeA = this.edgeA, edgeB = this.edgeB;
    const px = pt.x, py = pt.y;
    let inside2 = false;
    for (let k = 0, len = stripe.length; k < len; k++) {
      const a = edgeA[stripe[k]];
      const b = edgeB[stripe[k]];
      const aAbove = a.y > py, bAbove = b.y > py;
      if (aAbove === bAbove && a.y !== py && b.y !== py || a.x < px && b.x < px)
        continue;
      const cross = InternalClipper.crossProductSign(a, b, pt);
      if (cross === 0 && px >= (a.x < b.x ? a.x : b.x)) {
        return PointInPolygonResult.IsOn;
      }
      if (aAbove !== bAbove) {
        if (bAbove ? cross > 0 : cross < 0)
          inside2 = !inside2;
      }
    }
    return inside2 ? PointInPolygonResult.IsInside : PointInPolygonResult.IsOutside;
  }
};
var OutRec = class {
  idx = 0;
  owner = null;
  frontEdge = null;
  backEdge = null;
  pts = null;
  polypath = null;
  bounds = { left: 0, top: 0, right: 0, bottom: 0 };
  path = [];
  isOpen = false;
  splits = null;
  recursiveSplit = null;
  // the sweep's type for a ring it closed, until a split or redirect makes it stale
  isSweepRing = false;
  isSweepOuter = false;
  // placed where the sweep nests it, so rings the sweep put beside it can share its parent
  nestsAsSweep = false;
  // joined into its owner before closing, so the sweep nests rings beside it as beside its owner
  isJoined = false;
  // emptied other than by a join, so its owner doesn't stand in for it
  isDisposed = false;
  // TS: some point of the ring is off an edge that put it there, as a rounded crossing is. A ring without one lies
  // exactly on input edges, so a very small triangle of it is a region of the input and is kept
  hasRoundedPt = false;
  // TS: cleanCollinear has run on it, so its points are as they will be returned
  isCleaned = false;
  // Lazily built during PolyTree nesting; only valid once pts is stable.
  pipIndex = null;
  // Cleaned copy of pts for the containment fallback; same lifetime as pipIndex.
  cleanPath = null;
};
var RegionQuery = class {
  ring;
  ax;
  ay;
  qx;
  qy;
  // the centroid to within a unit, for finding it
  x;
  y;
  // the whole y at or just below the centroid
  height;
  isOuter;
  subj = 0;
  clip = 0;
  others = 0;
  constructor(ring) {
    this.ring = ring;
    const op = ring.pts;
    const a = op.pt, b = op.next.pt, c = op.prev.pt;
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    this.ax = a.x;
    this.ay = a.y;
    this.qx = bx + cx;
    this.qy = by + cy;
    this.x = a.x + this.qx / 3;
    this.y = a.y + this.qy / 3;
    this.height = a.y + Math.floor(this.qy / 3);
    this.isOuter = bx * cy - by * cx > 0;
    const limit = 1125899906842624;
    if (Math.abs(bx) > limit || Math.abs(by) > limit || Math.abs(cx) > limit || Math.abs(cy) > limit)
      this.subj = NaN;
  }
};
var RegionGrid = class _RegionGrid {
  cells = [];
  byHeight;
  // cells along each side
  count;
  left;
  top;
  cellWidth;
  cellHeight;
  constructor(regions) {
    let left = regions[0].x, right = left, top = regions[0].y, bottom = top;
    for (const region of regions) {
      if (region.x < left)
        left = region.x;
      else if (region.x > right)
        right = region.x;
      if (region.y < top)
        top = region.y;
      else if (region.y > bottom)
        bottom = region.y;
    }
    this.count = Math.ceil(Math.sqrt(regions.length));
    this.left = left;
    this.top = top;
    this.cellWidth = Math.max(1, (right - left) / this.count);
    this.cellHeight = Math.max(1, (bottom - top) / this.count);
    for (let i = this.count * this.count; i > 0; i--)
      this.cells.push([]);
    for (const region of regions)
      this.cells[this.row(region.y) * this.count + this.column(region.x)].push(region);
    this.byHeight = regions.slice().sort(_RegionGrid.compareHeights);
  }
  column(x) {
    const i = Math.floor((x - this.left) / this.cellWidth);
    return i < 0 ? 0 : i >= this.count ? this.count - 1 : i;
  }
  row(y) {
    const i = Math.floor((y - this.top) / this.cellHeight);
    return i < 0 ? 0 : i >= this.count ? this.count - 1 : i;
  }
  // returns, sorted by height, the regions whose centroids are within a unit of the bounds, and perhaps others.
  // Bounds over a large share of the grid get every region, which costs less than picking and sorting most of them.
  // Otherwise the regions are listed in scratch
  within(bounds, scratch) {
    const left = bounds.left - 1, top = bounds.top - 1, right = bounds.right + 1, bottom = bounds.bottom + 1;
    const firstColumn = this.column(left), lastColumn = this.column(right);
    const firstRow = this.row(top), lastRow = this.row(bottom);
    if ((lastColumn - firstColumn + 1) * (lastRow - firstRow + 1) * 4 > this.cells.length)
      return this.byHeight;
    scratch.length = 0;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        for (const region of this.cells[row * this.count + column]) {
          if (region.x >= left && region.x <= right && region.y >= top && region.y <= bottom)
            scratch.push(region);
        }
      }
    }
    if (scratch.length > 1)
      scratch.sort(_RegionGrid.compareHeights);
    return scratch;
  }
  static compareHeights(r1, r2) {
    return r1.height - r2.height;
  }
};
var HorzSegment = class {
  leftOp;
  rightOp;
  leftToRight;
  constructor(op) {
    this.leftOp = op;
    this.rightOp = null;
    this.leftToRight = true;
  }
};
var HorzJoin = class {
  op1;
  op2;
  constructor(ltor, rtol) {
    this.op1 = ltor;
    this.op2 = rtol;
  }
};
function compareHorzSegments(hs1, hs2) {
  if (hs1.rightOp === null) {
    return hs2.rightOp === null ? 0 : 1;
  }
  if (hs2.rightOp === null)
    return -1;
  return hs1.leftOp.pt.x - hs2.leftOp.pt.x;
}
function compareIntersectNodes(a, b) {
  if (a.pt.y !== b.pt.y)
    return a.pt.y > b.pt.y ? -1 : 1;
  if (a.pt.x !== b.pt.x)
    return a.pt.x < b.pt.x ? -1 : 1;
  return 0;
}
var Active = class {
  bot = { x: 0, y: 0 };
  top = { x: 0, y: 0 };
  curX = 0;
  // current (updated at every new scanline) - keep as number but ensure integer precision
  dx = 0;
  windDx = 0;
  // 1 or -1 depending on winding direction
  windCount = 0;
  windCount2 = 0;
  // winding count of the opposite polytype
  outrec = null;
  // AEL: 'active edge list' (Vatti's AET - active edge table)
  //     a linked list of all edges (from left to right) that are present
  //     (or 'active') within the current scanbeam (a horizontal 'beam' that
  //     sweeps from bottom to top over the paths in the clipping operation).
  prevInAEL = null;
  nextInAEL = null;
  // next horizontal waiting to be processed (see pushHorz)
  nextInSEL = null;
  // next edge ending at the top of the scanbeam (see ClipperBase.topEdges)
  nextAtTop = null;
  vertexTop = null;
  localMin = null;
  // the bottom of an edge 'bound' (also Vatti)
  isLeftBound = false;
  joinWith = JoinWith.None;
};
var ClipperEngine = {
  addLocMin(vert, polytype, isOpen, minimaList) {
    if ((vert.flags & VertexFlags.LocalMin) !== VertexFlags.None)
      return;
    vert.flags |= VertexFlags.LocalMin;
    const lm = new LocalMinima(vert, polytype, isOpen);
    minimaList.push(lm);
  },
  addPathsToVertexList(paths, polytype, isOpen, minimaList, vertexList) {
    for (let i = 0, len = paths.length; i < len; i++) {
      const path = paths[i];
      let v0 = null;
      let prevV = null;
      let prevPt = null;
      for (let j = 0, len2 = path.length; j < len2; j++) {
        const pt = path[j];
        if (v0 === null) {
          v0 = new Vertex(pt, VertexFlags.None, null);
          prevV = v0;
          prevPt = pt;
        } else if (!(prevPt.x === pt.x && prevPt.y === pt.y)) {
          const currV2 = new Vertex(pt, VertexFlags.None, prevV);
          prevV.next = currV2;
          prevV = currV2;
          prevPt = pt;
        }
      }
      if (prevV?.prev == null)
        continue;
      if (!isOpen && prevV.pt.x === v0.pt.x && prevV.pt.y === v0.pt.y)
        prevV = prevV.prev;
      prevV.next = v0;
      v0.prev = prevV;
      vertexList.push(v0);
      if (!isOpen && v0.next === v0.prev)
        continue;
      let goingUp;
      if (isOpen) {
        let currV2 = v0.next;
        while (currV2 !== v0 && currV2.pt.y === v0.pt.y)
          currV2 = currV2.next;
        goingUp = currV2.pt.y <= v0.pt.y;
        if (goingUp) {
          v0.flags = VertexFlags.OpenStart;
          ClipperEngine.addLocMin(v0, polytype, true, minimaList);
        } else {
          v0.flags = VertexFlags.OpenStart | VertexFlags.LocalMax;
        }
      } else {
        prevV = v0.prev;
        while (prevV !== v0 && prevV.pt.y === v0.pt.y)
          prevV = prevV.prev;
        if (prevV === v0)
          continue;
        goingUp = prevV.pt.y > v0.pt.y;
      }
      const goingUp0 = goingUp;
      prevV = v0;
      let currV = v0.next;
      while (currV !== v0) {
        if (currV.pt.y > prevV.pt.y && goingUp) {
          prevV.flags |= VertexFlags.LocalMax;
          goingUp = false;
        } else if (currV.pt.y < prevV.pt.y && !goingUp) {
          goingUp = true;
          ClipperEngine.addLocMin(prevV, polytype, isOpen, minimaList);
        }
        prevV = currV;
        currV = currV.next;
      }
      if (isOpen) {
        prevV.flags |= VertexFlags.OpenEnd;
        if (goingUp)
          prevV.flags |= VertexFlags.LocalMax;
        else
          ClipperEngine.addLocMin(prevV, polytype, isOpen, minimaList);
      } else if (goingUp !== goingUp0) {
        if (goingUp0)
          ClipperEngine.addLocMin(prevV, polytype, false, minimaList);
        else
          prevV.flags |= VertexFlags.LocalMax;
      }
    }
  }
};
var ClipperBase = class _ClipperBase {
  cliptype = ClipType.NoClip;
  fillrule = FillRule.EvenOdd;
  actives = null;
  sel = null;
  // X bounds of the horizontal being processed, written by resetHorzDirection
  // (C# passes these as 'out' parameters)
  horzLeft = 0;
  horzRight = 0;
  minimaList = [];
  intersectList = [];
  vertexList = [];
  // TS: the reusable data attached since the last clear()
  attachedData = /* @__PURE__ */ new Set();
  outrecList = [];
  scanlineHeap = new ScanlineHeap();
  // For very small inputs, a heap + set can cost more than it saves.
  // Use an array-based scanline mode initially, and upgrade to heap+set
  // automatically if the scanline list grows beyond a threshold.
  scanlineArr = [];
  useScanlineArray = false;
  horzSegList = [];
  horzJoinList = [];
  currentLocMin = 0;
  // y of minimaList[currentLocMin], cached so popScanline doesn't chase
  // minimaList -> vertex -> pt on every call. hasLocMin is false once all
  // minima are consumed (an integer sentinel keeps the field a Smi for V8).
  nextLocMinY = 0;
  hasLocMin = false;
  currentBotY = 0;
  // True when every active edge's curX already equals topX(edge, topY) for the
  // scanbeam top being processed (set by buildIntersectList when its scan
  // finds no inversions, i.e. no intersections; consumed by doTopOfScanbeam).
  curXValidAtTop = false;
  // Edges ending at the top of the scanbeam, chained in AEL order through nextAtTop.
  // Used only by the doTopOfScanbeam that follows a scan without inversions.
  topEdges = null;
  // AEL positions [selLo, selHi), starting at edge selFirst, whose curX order is broken. Edges outside every window
  // are already in place. selMaxX is the largest curX before the window's last edge
  selLo = [];
  selHi = [];
  selMaxX = [];
  selFirst = [];
  // edges by AEL position, filled only inside the windows
  selOrder = [];
  isSortedMinimaList = false;
  // When there are no open paths, a lot of open-path branching becomes dead code,
  // and the sweep short-circuits on this. Held on each clipper, as in C++.
  hasOpenPaths = false;
  usingPolytree = false;
  succeeded = false;
  // Cache Z callback for the duration of an execute to avoid repeated virtual calls
  // to getZCallback() in hot paths.
  zCallbackInternal = void 0;
  // points that split and the join checks make at a crossing, which intersectEdges
  // does not pass to setZ; collected only while a crossing is processed with a Z callback
  collectCrossingOps = false;
  crossingOps = [];
  // y ranges of input that the sweep crosses without the active edge list emptying,
  // sorted by top and built on first use: [top, bottom, 1 if small else 0] per band
  sweepBands = [];
  // TS: the vertices of the closed input paths and a hash table of their places in that list, built once a run has
  // asked hasInputSide a few times, which inputSideScans counts
  inputVertices = [];
  inputTable = null;
  inputSideScans = 0;
  // TS: the very small triangles waiting on resolveRegions while it cleans the rings
  pendingRegions = null;
  preserveCollinear = true;
  reverseSolution = false;
  // Ring edge count below which a StripeIndex does not pay off when nesting a PolyTree;
  // brute force instead. 64 is upstream's empirical break-even. Also a testing knob:
  // high forces brute-force nesting, low forces stripe indexing.
  pipIndexThreshold = StripeIndex.defaultThreshold;
  constructor() {
  }
  // Z-coordinate callback support
  // Override in subclasses (Clipper64/ClipperD) to provide callback
  getZCallback() {
    return void 0;
  }
  xyEqual(pt1, pt2) {
    return pt1.x === pt2.x && pt1.y === pt2.y;
  }
  setZ(ae1, ae2, op) {
    const zCallback = this.zCallbackInternal;
    if (!zCallback)
      return;
    const intersectPt = { x: op.pt.x, y: op.pt.y, z: 0 };
    op.pt = intersectPt;
    if (_ClipperBase.getPolyType(ae1) === PathType.Subject) {
      if (this.xyEqual(intersectPt, ae1.bot)) {
        intersectPt.z = ae1.bot.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae1.top)) {
        intersectPt.z = ae1.top.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae2.bot)) {
        intersectPt.z = ae2.bot.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae2.top)) {
        intersectPt.z = ae2.top.z ?? 0;
      } else {
        intersectPt.z = 0;
      }
      zCallback(ae1.bot, ae1.top, ae2.bot, ae2.top, intersectPt);
    } else {
      if (this.xyEqual(intersectPt, ae2.bot)) {
        intersectPt.z = ae2.bot.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae2.top)) {
        intersectPt.z = ae2.top.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae1.bot)) {
        intersectPt.z = ae1.bot.z ?? 0;
      } else if (this.xyEqual(intersectPt, ae1.top)) {
        intersectPt.z = ae1.top.z ?? 0;
      } else {
        intersectPt.z = 0;
      }
      zCallback(ae2.bot, ae2.top, ae1.bot, ae1.top, intersectPt);
    }
  }
  // Calls setZ for each collected point it has not reached. setZ replaces a point's
  // pt with a copy, so a point still holding pt itself has not been reached.
  setCrossingZ(ae1, ae2, pt) {
    this.collectCrossingOps = false;
    const ops = this.crossingOps;
    if (ops.length === 0)
      return;
    const first = _ClipperBase.isOpen(ae2) ? ae2 : ae1;
    const second = first === ae1 ? ae2 : ae1;
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].pt === pt)
        this.setZ(first, second, ops[i]);
    }
    ops.length = 0;
  }
  // Helper functions
  static isOdd(val) {
    return (val & 1) !== 0;
  }
  static isHotEdge(ae) {
    return ae.outrec != null;
  }
  static isOpen(ae) {
    return ae.localMin.isOpen;
  }
  static isOpenEnd(ae) {
    return ae.localMin.isOpen && _ClipperBase.isOpenEndVertex(ae.vertexTop);
  }
  static isOpenEndVertex(v) {
    return (v.flags & (VertexFlags.OpenStart | VertexFlags.OpenEnd)) !== VertexFlags.None;
  }
  static getPrevHotEdge(ae) {
    let prev = ae.prevInAEL;
    while (prev !== null && (prev.localMin.isOpen || !_ClipperBase.isHotEdge(prev))) {
      prev = prev.prevInAEL;
    }
    return prev;
  }
  static isFront(ae) {
    return ae === ae.outrec.frontEdge;
  }
  /*******************************************************************************
  *  Dx:                             0(90deg)                                    *
  *                                  |                                           *
  *               +inf (180deg) <--- o ---> -inf (0deg)                          *
  *******************************************************************************/
  static getDx(pt1, pt2) {
    const dy = pt2.y - pt1.y;
    if (dy !== 0) {
      return (pt2.x - pt1.x) / dy;
    }
    return pt2.x > pt1.x ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  }
  static topX(ae, currentY) {
    if (currentY === ae.top.y || ae.top.x === ae.bot.x)
      return ae.top.x;
    if (currentY === ae.bot.y)
      return ae.bot.x;
    return ae.bot.x + InternalClipper.roundToEven(ae.dx * (currentY - ae.bot.y));
  }
  static isHorizontal(ae) {
    return ae.dx === Number.NEGATIVE_INFINITY || ae.dx === Number.POSITIVE_INFINITY;
  }
  static isHeadingRightHorz(ae) {
    return ae.dx === Number.NEGATIVE_INFINITY;
  }
  static isHeadingLeftHorz(ae) {
    return ae.dx === Number.POSITIVE_INFINITY;
  }
  static getPolyType(ae) {
    return ae.localMin.polytype;
  }
  static isSamePolyType(ae1, ae2) {
    return ae1.localMin.polytype === ae2.localMin.polytype;
  }
  static setDx(ae) {
    ae.dx = _ClipperBase.getDx(ae.bot, ae.top);
  }
  static nextVertex(ae) {
    return ae.windDx > 0 ? ae.vertexTop.next : ae.vertexTop.prev;
  }
  static prevPrevVertex(ae) {
    return ae.windDx > 0 ? ae.vertexTop.prev.prev : ae.vertexTop.next.next;
  }
  static isMaximaVertex(v) {
    return (v.flags & VertexFlags.LocalMax) !== VertexFlags.None;
  }
  static isMaximaEdge(ae) {
    return (ae.vertexTop.flags & VertexFlags.LocalMax) !== VertexFlags.None;
  }
  static getMaximaPair(ae) {
    let ae2 = ae.nextInAEL;
    while (ae2 !== null) {
      if (ae2.vertexTop === ae.vertexTop)
        return ae2;
      ae2 = ae2.nextInAEL;
    }
    return null;
  }
  // optimization (not in C# reference): fast bounding box overlap check for segment intersection
  boundingBoxesOverlap(p1, p2, p3, p4) {
    const min1x = p1.x < p2.x ? p1.x : p2.x;
    const max2x = p3.x > p4.x ? p3.x : p4.x;
    if (max2x < min1x)
      return false;
    const max1x = p1.x > p2.x ? p1.x : p2.x;
    const min2x = p3.x < p4.x ? p3.x : p4.x;
    if (max1x < min2x)
      return false;
    const min1y = p1.y < p2.y ? p1.y : p2.y;
    const max2y = p3.y > p4.y ? p3.y : p4.y;
    if (max2y < min1y)
      return false;
    const max1y = p1.y > p2.y ? p1.y : p2.y;
    const min2y = p3.y < p4.y ? p3.y : p4.y;
    return max1y >= min2y;
  }
  clearSolutionOnly() {
    while (this.actives !== null)
      this.deleteFromAEL(this.actives);
    this.scanlineHeap.clear();
    this.scanlineArr.length = 0;
    this.disposeIntersectNodes();
    this.outrecList.length = 0;
    this.horzSegList.length = 0;
    this.horzJoinList.length = 0;
    this.collectCrossingOps = false;
    this.crossingOps.length = 0;
    this.sweepBands.length = 0;
    this.inputVertices.length = 0;
    this.inputTable = null;
    this.inputSideScans = 0;
    this.pendingRegions = null;
    this.topEdges = null;
    this.selFirst.length = 0;
    this.selOrder.length = 0;
  }
  clear() {
    this.clearSolutionOnly();
    this.minimaList.length = 0;
    this.vertexList.length = 0;
    this.attachedData.clear();
    this.currentLocMin = 0;
    this.isSortedMinimaList = false;
    this.hasOpenPaths = false;
  }
  reset() {
    if (!this.isSortedMinimaList) {
      this.minimaList.sort((a, b) => b.vertex.pt.y - a.vertex.pt.y || a.vertex.pt.x - b.vertex.pt.x);
      this.isSortedMinimaList = true;
    }
    this.scanlineHeap.clear();
    this.scanlineArr.length = 0;
    this.useScanlineArray = this.minimaList.length <= 16;
    this.currentBotY = 0;
    this.currentLocMin = 0;
    this.hasLocMin = this.minimaList.length > 0;
    this.nextLocMinY = this.hasLocMin ? this.minimaList[0].vertex.pt.y : 0;
    this.actives = null;
    this.sel = null;
    this.curXValidAtTop = false;
    this.succeeded = true;
  }
  upgradeScanlineStructureFromArray() {
    const arr = this.scanlineArr;
    for (let i = 0, len = arr.length; i < len; i++) {
      const y = arr[i];
      this.scanlineHeap.push(y);
    }
    arr.length = 0;
    this.useScanlineArray = false;
  }
  insertScanline(y) {
    if (this.useScanlineArray) {
      const arr = this.scanlineArr;
      for (let i = 0, len = arr.length; i < len; i++) {
        if (arr[i] === y)
          return;
      }
      arr.push(y);
      if (arr.length > 64)
        this.upgradeScanlineStructureFromArray();
      return;
    }
    this.scanlineHeap.push(y);
  }
  // Returns the next scanline Y value, or null if empty.
  // Avoids allocating a wrapper object on every call in the main sweep loop.
  // The next scanline is the larger of the next local minima's y (local minima
  // are sorted by descending y) and the top of the scanline list. A y taken
  // from a local minima isn't consumed here; it stays pending until
  // popLocalMinima, so insertLocalMinimaIntoAEL must run before the next pop.
  popScanline() {
    const hasLocMin = this.hasLocMin;
    const locMinY = this.nextLocMinY;
    if (this.useScanlineArray) {
      const arr = this.scanlineArr;
      const len = arr.length;
      if (len === 0)
        return hasLocMin ? locMinY : null;
      let bestIdx = 0;
      let bestY = arr[0];
      for (let i = 1; i < len; i++) {
        const v = arr[i];
        if (v > bestY) {
          bestY = v;
          bestIdx = i;
        }
      }
      if (hasLocMin && locMinY > bestY)
        return locMinY;
      arr[bestIdx] = arr[len - 1];
      arr.pop();
      return bestY;
    }
    const top = this.scanlineHeap.peek();
    if (top === null)
      return hasLocMin ? locMinY : null;
    if (hasLocMin && locMinY > top)
      return locMinY;
    this.scanlineHeap.pop();
    while (this.scanlineHeap.peek() === top)
      this.scanlineHeap.pop();
    return top;
  }
  hasLocMinAtY(y) {
    return this.hasLocMin && this.nextLocMinY === y;
  }
  popLocalMinima() {
    const lm = this.minimaList[this.currentLocMin++];
    this.hasLocMin = this.currentLocMin < this.minimaList.length;
    this.nextLocMinY = this.hasLocMin ? this.minimaList[this.currentLocMin].vertex.pt.y : 0;
    return lm;
  }
  addPath(path, polytype, isOpen = false) {
    const tmp = [path];
    this.addPaths(tmp, polytype, isOpen);
  }
  addPaths(paths, polytype, isOpen = false) {
    if (isOpen)
      this.hasOpenPaths = true;
    this.isSortedMinimaList = false;
    ClipperEngine.addPathsToVertexList(paths, polytype, isOpen, this.minimaList, this.vertexList);
  }
  addReuseableData(reuseableData) {
    if (reuseableData["minimaList"].length === 0)
      return;
    this.isSortedMinimaList = false;
    const copies = this.attachedData.has(reuseableData) ? _ClipperBase.copyVertices(reuseableData["vertexList"]) : null;
    this.attachedData.add(reuseableData);
    for (const lm of reuseableData["minimaList"]) {
      const vertex = copies === null ? lm.vertex : copies.get(lm.vertex);
      this.minimaList.push(new LocalMinima(vertex, lm.polytype, lm.isOpen));
      if (lm.isOpen)
        this.hasOpenPaths = true;
    }
  }
  // Copies each ring of vertices, given by its head, and maps every vertex to its copy
  static copyVertices(heads) {
    const copies = /* @__PURE__ */ new Map();
    for (const head of heads) {
      const headCopy = new Vertex(head.pt, head.flags, null);
      copies.set(head, headCopy);
      let prev = headCopy;
      for (let v = head.next; v !== head; v = v.next) {
        const copy = new Vertex(v.pt, v.flags, prev);
        copies.set(v, copy);
        prev.next = copy;
        prev = copy;
      }
      prev.next = headCopy;
      headCopy.prev = prev;
    }
    return copies;
  }
  deleteFromAEL(ae) {
    const prev = ae.prevInAEL;
    const next = ae.nextInAEL;
    if (prev === null && next === null && ae !== this.actives)
      return;
    if (prev !== null) {
      prev.nextInAEL = next;
    } else {
      this.actives = next;
    }
    if (next !== null)
      next.prevInAEL = prev;
  }
  getBounds() {
    const bounds = {
      left: Number.MAX_SAFE_INTEGER,
      top: Number.MAX_SAFE_INTEGER,
      right: Number.MIN_SAFE_INTEGER,
      bottom: Number.MIN_SAFE_INTEGER
    };
    for (const t of this.vertexList) {
      let v = t;
      do {
        if (v.pt.x < bounds.left)
          bounds.left = v.pt.x;
        if (v.pt.x > bounds.right)
          bounds.right = v.pt.x;
        if (v.pt.y < bounds.top)
          bounds.top = v.pt.y;
        if (v.pt.y > bounds.bottom)
          bounds.bottom = v.pt.y;
        v = v.next;
      } while (v !== t);
    }
    return Rect64Utils.isEmpty(bounds) ? { left: 0, top: 0, right: 0, bottom: 0 } : bounds;
  }
  executeInternal(ct, fillRule) {
    if (ct === ClipType.NoClip) {
      this.succeeded = true;
      return;
    }
    this.zCallbackInternal = this.getZCallback();
    this.fillrule = fillRule;
    this.cliptype = ct;
    this.reset();
    let y = this.popScanline();
    if (y === null)
      return;
    while (this.succeeded) {
      this.insertLocalMinimaIntoAEL(y);
      let ae;
      while ((ae = this.popHorz()) !== null)
        this.doHorizontal(ae);
      if (this.horzSegList.length > 0) {
        this.convertHorzSegsToJoins();
        this.horzSegList.length = 0;
      }
      this.currentBotY = y;
      const nextY = this.popScanline();
      if (nextY === null)
        break;
      y = nextY;
      this.doIntersections(y);
      this.doTopOfScanbeam(y);
      while ((ae = this.popHorz()) !== null)
        this.doHorizontal(ae);
    }
    if (this.succeeded)
      this.processHorzJoins();
  }
  insertLocalMinimaIntoAEL(botY) {
    let finger = null;
    while (this.hasLocMinAtY(botY)) {
      const localMinima = this.popLocalMinima();
      let leftBound;
      if ((localMinima.vertex.flags & VertexFlags.OpenStart) !== VertexFlags.None) {
        leftBound = null;
      } else {
        leftBound = new Active();
        leftBound.bot = localMinima.vertex.pt;
        leftBound.curX = localMinima.vertex.pt.x;
        leftBound.windDx = -1;
        leftBound.vertexTop = localMinima.vertex.prev;
        leftBound.top = localMinima.vertex.prev.pt;
        leftBound.outrec = null;
        leftBound.localMin = localMinima;
        _ClipperBase.setDx(leftBound);
      }
      let rightBound;
      if ((localMinima.vertex.flags & VertexFlags.OpenEnd) !== VertexFlags.None) {
        rightBound = null;
      } else {
        rightBound = new Active();
        rightBound.bot = localMinima.vertex.pt;
        rightBound.curX = localMinima.vertex.pt.x;
        rightBound.windDx = 1;
        rightBound.vertexTop = localMinima.vertex.next;
        rightBound.top = localMinima.vertex.next.pt;
        rightBound.outrec = null;
        rightBound.localMin = localMinima;
        _ClipperBase.setDx(rightBound);
      }
      if (leftBound !== null && rightBound !== null) {
        if (_ClipperBase.isHorizontal(leftBound)) {
          if (_ClipperBase.isHeadingRightHorz(leftBound)) {
            const tmp = leftBound;
            leftBound = rightBound;
            rightBound = tmp;
          }
        } else if (_ClipperBase.isHorizontal(rightBound)) {
          if (_ClipperBase.isHeadingLeftHorz(rightBound)) {
            const tmp = leftBound;
            leftBound = rightBound;
            rightBound = tmp;
          }
        } else if (leftBound.dx < rightBound.dx) {
          const tmp = leftBound;
          leftBound = rightBound;
          rightBound = tmp;
        }
      } else if (leftBound === null) {
        leftBound = rightBound;
        rightBound = null;
      }
      let contributing;
      leftBound.isLeftBound = true;
      this.insertLeftEdge(leftBound, finger);
      finger = leftBound;
      if (!this.hasOpenPaths) {
        this.setWindCountForClosedPathEdge(leftBound);
        contributing = this.isContributingClosed(leftBound);
      } else if (_ClipperBase.isOpen(leftBound)) {
        this.setWindCountForOpenPathEdge(leftBound);
        contributing = this.isContributingOpen(leftBound);
      } else {
        this.setWindCountForClosedPathEdge(leftBound);
        contributing = this.isContributingClosed(leftBound);
      }
      if (rightBound !== null) {
        rightBound.windCount = leftBound.windCount;
        rightBound.windCount2 = leftBound.windCount2;
        this.insertRightEdge(leftBound, rightBound);
        if (contributing) {
          this.addLocalMinPoly(leftBound, rightBound, leftBound.bot, true);
          if (!_ClipperBase.isHorizontal(leftBound)) {
            this.checkJoinLeft(leftBound, leftBound.bot);
          }
        }
        while (rightBound.nextInAEL !== null && this.isValidAelOrder(rightBound.nextInAEL, rightBound)) {
          this.intersectEdges(rightBound, rightBound.nextInAEL, rightBound.bot);
          this.swapPositionsInAEL(rightBound, rightBound.nextInAEL);
        }
        if (_ClipperBase.isHorizontal(rightBound)) {
          this.pushHorz(rightBound);
        } else {
          this.checkJoinRight(rightBound, rightBound.bot);
          this.insertScanline(rightBound.top.y);
        }
      } else if (contributing && this.hasOpenPaths) {
        this.startOpenPath(leftBound, leftBound.bot);
      }
      if (_ClipperBase.isHorizontal(leftBound)) {
        this.pushHorz(leftBound);
      } else {
        this.insertScanline(leftBound.top.y);
      }
    }
  }
  pushHorz(ae) {
    ae.nextInSEL = this.sel;
    this.sel = ae;
  }
  popHorz() {
    const ae = this.sel;
    if (ae === null)
      return null;
    this.sel = this.sel.nextInSEL;
    return ae;
  }
  doHorizontal(horz) {
    if (!this.hasOpenPaths) {
      this.doHorizontalClosed(horz);
      return;
    }
    const horzIsOpen = _ClipperBase.isOpen(horz);
    const y = horz.bot.y;
    const hasZ = this.zCallbackInternal !== void 0;
    const vertexMax = horzIsOpen ? this.getCurrYMaximaVertexOpen(horz) : this.getCurrYMaximaVertex(horz);
    let isLeftToRight = this.resetHorzDirection(horz, vertexMax);
    let leftX2 = this.horzLeft;
    let rightX2 = this.horzRight;
    if (_ClipperBase.isHotEdge(horz)) {
      const op = this.addOutPt(horz, horz.bot.z === void 0 ? { x: horz.curX, y } : { x: horz.curX, y, z: horz.bot.z });
      this.addToHorzSegList(op);
    }
    while (true) {
      let ae = isLeftToRight ? horz.nextInAEL : horz.prevInAEL;
      while (ae !== null) {
        if (ae.vertexTop === vertexMax) {
          if (_ClipperBase.isHotEdge(horz) && this.isJoined(ae))
            this.split(ae, ae.top);
          if (_ClipperBase.isHotEdge(horz)) {
            while (horz.vertexTop !== vertexMax) {
              this.addOutPt(horz, horz.top);
              this.updateEdgeIntoAEL(horz);
            }
            if (isLeftToRight) {
              this.addLocalMaxPoly(horz, ae, horz.top);
            } else {
              this.addLocalMaxPoly(ae, horz, horz.top);
            }
          }
          this.deleteFromAEL(ae);
          this.deleteFromAEL(horz);
          return;
        }
        if (vertexMax !== horz.vertexTop || _ClipperBase.isOpenEnd(horz)) {
          if (isLeftToRight && ae.curX > rightX2 || !isLeftToRight && ae.curX < leftX2)
            break;
          if (ae.curX === horz.top.x && !_ClipperBase.isHorizontal(ae)) {
            const pt2 = _ClipperBase.nextVertex(horz).pt;
            if (_ClipperBase.isOpen(ae) && !_ClipperBase.isSamePolyType(ae, horz) && !_ClipperBase.isHotEdge(ae)) {
              if (isLeftToRight && _ClipperBase.topX(ae, pt2.y) > pt2.x || !isLeftToRight && _ClipperBase.topX(ae, pt2.y) < pt2.x)
                break;
            } else if (isLeftToRight && _ClipperBase.topX(ae, pt2.y) >= pt2.x || !isLeftToRight && _ClipperBase.topX(ae, pt2.y) <= pt2.x)
              break;
          }
        }
        const pt = { x: ae.curX, y };
        if (hasZ)
          this.collectCrossingOps = true;
        if (isLeftToRight) {
          this.intersectEdges(horz, ae, pt);
          this.swapPositionsInAEL(horz, ae);
          this.checkJoinLeft(ae, pt);
          if (hasZ)
            this.setCrossingZ(horz, ae, pt);
          horz.curX = ae.curX;
          ae = horz.nextInAEL;
        } else {
          this.intersectEdges(ae, horz, pt);
          this.swapPositionsInAEL(ae, horz);
          this.checkJoinRight(ae, pt);
          if (hasZ)
            this.setCrossingZ(ae, horz, pt);
          horz.curX = ae.curX;
          ae = horz.prevInAEL;
        }
        if (_ClipperBase.isHotEdge(horz)) {
          this.addToHorzSegList(this.getLastOp(horz));
        }
      }
      if (horzIsOpen && _ClipperBase.isOpenEnd(horz)) {
        if (_ClipperBase.isHotEdge(horz)) {
          this.addOutPt(horz, horz.top);
          if (_ClipperBase.isFront(horz)) {
            horz.outrec.frontEdge = null;
          } else {
            horz.outrec.backEdge = null;
          }
          horz.outrec = null;
        }
        this.deleteFromAEL(horz);
        return;
      }
      if (_ClipperBase.nextVertex(horz).pt.y !== horz.top.y) {
        break;
      }
      if (_ClipperBase.isHotEdge(horz)) {
        this.addOutPt(horz, horz.top);
      }
      this.updateEdgeIntoAEL(horz);
      isLeftToRight = this.resetHorzDirection(horz, vertexMax);
      leftX2 = this.horzLeft;
      rightX2 = this.horzRight;
    }
    if (_ClipperBase.isHotEdge(horz)) {
      const op = this.addOutPt(horz, horz.top);
      this.addToHorzSegList(op);
    }
    this.updateEdgeIntoAEL(horz);
  }
  // Closed-path-only horizontal processing (no open-path branching).
  doHorizontalClosed(horz) {
    const y = horz.bot.y;
    const hasZ = this.zCallbackInternal !== void 0;
    const vertexMax = this.getCurrYMaximaVertex(horz);
    let isLeftToRight = this.resetHorzDirection(horz, vertexMax);
    let leftX2 = this.horzLeft;
    let rightX2 = this.horzRight;
    if (_ClipperBase.isHotEdge(horz)) {
      const op = this.addOutPt(horz, horz.bot.z === void 0 ? { x: horz.curX, y } : { x: horz.curX, y, z: horz.bot.z });
      this.addToHorzSegList(op);
    }
    while (true) {
      let ae = isLeftToRight ? horz.nextInAEL : horz.prevInAEL;
      while (ae !== null) {
        if (ae.vertexTop === vertexMax) {
          if (_ClipperBase.isHotEdge(horz) && this.isJoined(ae))
            this.split(ae, ae.top);
          if (_ClipperBase.isHotEdge(horz)) {
            while (horz.vertexTop !== vertexMax) {
              this.addOutPt(horz, horz.top);
              this.updateEdgeIntoAEL(horz);
            }
            if (isLeftToRight) {
              this.addLocalMaxPoly(horz, ae, horz.top);
            } else {
              this.addLocalMaxPoly(ae, horz, horz.top);
            }
          }
          this.deleteFromAEL(ae);
          this.deleteFromAEL(horz);
          return;
        }
        if (vertexMax !== horz.vertexTop) {
          if (isLeftToRight && ae.curX > rightX2 || !isLeftToRight && ae.curX < leftX2)
            break;
          if (ae.curX === horz.top.x && !_ClipperBase.isHorizontal(ae)) {
            const nextPt = _ClipperBase.nextVertex(horz).pt;
            const tx = _ClipperBase.topX(ae, nextPt.y);
            if (isLeftToRight && tx >= nextPt.x || !isLeftToRight && tx <= nextPt.x)
              break;
          }
        }
        const pt = { x: ae.curX, y };
        if (hasZ)
          this.collectCrossingOps = true;
        if (isLeftToRight) {
          this.intersectEdges(horz, ae, pt);
          this.swapPositionsInAEL(horz, ae);
          this.checkJoinLeft(ae, pt);
          if (hasZ)
            this.setCrossingZ(horz, ae, pt);
          horz.curX = ae.curX;
          ae = horz.nextInAEL;
        } else {
          this.intersectEdges(ae, horz, pt);
          this.swapPositionsInAEL(ae, horz);
          this.checkJoinRight(ae, pt);
          if (hasZ)
            this.setCrossingZ(ae, horz, pt);
          horz.curX = ae.curX;
          ae = horz.prevInAEL;
        }
        if (_ClipperBase.isHotEdge(horz)) {
          this.addToHorzSegList(this.getLastOp(horz));
        }
      }
      if (_ClipperBase.nextVertex(horz).pt.y !== horz.top.y) {
        break;
      }
      if (_ClipperBase.isHotEdge(horz)) {
        this.addOutPt(horz, horz.top);
      }
      this.updateEdgeIntoAEL(horz);
      isLeftToRight = this.resetHorzDirection(horz, vertexMax);
      leftX2 = this.horzLeft;
      rightX2 = this.horzRight;
    }
    if (_ClipperBase.isHotEdge(horz)) {
      const op = this.addOutPt(horz, horz.top);
      this.addToHorzSegList(op);
    }
    this.updateEdgeIntoAEL(horz);
  }
  convertHorzSegsToJoins() {
    const list = this.horzSegList;
    let k = 0;
    for (let i = 0, len = list.length; i < len; i++) {
      const hs = list[i];
      if (this.updateHorzSegment(hs))
        list[k++] = hs;
    }
    if (k < 2)
      return;
    list.length = k;
    this.horzSegList.sort(compareHorzSegments);
    let sorted = true;
    for (let i = 0; i < k - 1; i++) {
      const hs1 = this.horzSegList[i];
      for (let j = i + 1; j < k; j++) {
        const hs2 = this.horzSegList[j];
        if (hs2.leftOp.pt.x >= hs1.rightOp.pt.x) {
          if (sorted)
            break;
          continue;
        }
        if (hs2.leftToRight === hs1.leftToRight || hs2.rightOp.pt.x <= hs1.leftOp.pt.x)
          continue;
        const hs2LeftX = hs2.leftOp.pt.x;
        const currY = hs1.leftOp.pt.y;
        if (hs1.leftToRight) {
          while (hs1.leftOp.next.pt.y === currY && hs1.leftOp.next.pt.x <= hs2.leftOp.pt.x)
            hs1.leftOp = hs1.leftOp.next;
          while (hs2.leftOp.prev.pt.y === currY && hs2.leftOp.prev.pt.x <= hs1.leftOp.pt.x)
            hs2.leftOp = hs2.leftOp.prev;
          const join = new HorzJoin(this.duplicateOp(hs1.leftOp, true), this.duplicateOp(hs2.leftOp, false));
          this.horzJoinList.push(join);
        } else {
          while (hs1.leftOp.prev.pt.y === currY && hs1.leftOp.prev.pt.x <= hs2.leftOp.pt.x)
            hs1.leftOp = hs1.leftOp.prev;
          while (hs2.leftOp.next.pt.y === currY && hs2.leftOp.next.pt.x <= hs1.leftOp.pt.x)
            hs2.leftOp = hs2.leftOp.next;
          const join = new HorzJoin(this.duplicateOp(hs2.leftOp, true), this.duplicateOp(hs1.leftOp, false));
          this.horzJoinList.push(join);
        }
        sorted = sorted && hs2.leftOp.pt.x === hs2LeftX;
      }
    }
  }
  updateHorzSegment(hs) {
    const op = hs.leftOp;
    const outrec = this.getRealOutRec(op.outrec);
    const outrecHasEdges = outrec.frontEdge !== null;
    const currY = op.pt.y;
    let opP = op;
    let opN = op;
    if (outrecHasEdges) {
      const opA = outrec.pts;
      const opZ = opA.next;
      while (opP !== opZ && opP.prev.pt.y === currY)
        opP = opP.prev;
      while (opN !== opA && opN.next.pt.y === currY)
        opN = opN.next;
    } else {
      while (opP.prev !== opN && opP.prev.pt.y === currY)
        opP = opP.prev;
      while (opN.next !== opP && opN.next.pt.y === currY)
        opN = opN.next;
    }
    const result = this.setHorzSegHeadingForward(hs, opP, opN) && hs.leftOp.horz === null;
    if (result) {
      hs.leftOp.horz = hs;
    } else {
      hs.rightOp = null;
    }
    return result;
  }
  setHorzSegHeadingForward(hs, opP, opN) {
    if (opP.pt.x === opN.pt.x)
      return false;
    if (opP.pt.x < opN.pt.x) {
      hs.leftOp = opP;
      hs.rightOp = opN;
      hs.leftToRight = true;
    } else {
      hs.leftOp = opN;
      hs.rightOp = opP;
      hs.leftToRight = false;
    }
    return true;
  }
  duplicateOp(op, insertAfter) {
    const result = new OutPt(op.pt, op.outrec);
    if (insertAfter) {
      result.next = op.next;
      result.next.prev = result;
      result.prev = op;
      op.next = result;
    } else {
      result.prev = op.prev;
      result.prev.next = result;
      result.next = op;
      op.prev = result;
    }
    return result;
  }
  getRealOutRec(outRec) {
    while (outRec !== null && outRec.pts === null) {
      outRec = outRec.owner;
    }
    return outRec;
  }
  doIntersections(y) {
    if (this.buildIntersectList(y)) {
      this.processIntersectList();
      this.disposeIntersectNodes();
    }
  }
  doTopOfScanbeam(y) {
    if (this.curXValidAtTop) {
      this.curXValidAtTop = false;
      for (let ae2 = this.topEdges; ae2 !== null; ae2 = ae2.nextAtTop) {
        if (ae2.prevInAEL !== null ? ae2.prevInAEL.nextInAEL !== ae2 : this.actives !== ae2)
          continue;
        if (_ClipperBase.isMaximaEdge(ae2))
          this.doMaxima(ae2);
        else
          this.doIntermediateVertex(ae2);
      }
      return;
    }
    let ae = this.actives;
    while (ae !== null) {
      if (ae.top.y === y) {
        ae.curX = ae.top.x;
        if (_ClipperBase.isMaximaEdge(ae)) {
          ae = this.doMaxima(ae);
          continue;
        } else {
          this.doIntermediateVertex(ae);
        }
      } else {
        ae.curX = _ClipperBase.topX(ae, y);
      }
      ae = ae.nextInAEL;
    }
  }
  doIntermediateVertex(ae) {
    if (_ClipperBase.isHotEdge(ae))
      this.addOutPt(ae, ae.top);
    this.updateEdgeIntoAEL(ae);
    if (_ClipperBase.isHorizontal(ae)) {
      this.pushHorz(ae);
    }
  }
  processHorzJoins() {
    let lastSplit = null;
    for (const j of this.horzJoinList) {
      const or1 = this.getRealOutRec(j.op1.outrec);
      const or2 = this.getRealOutRec(j.op2.outrec);
      const op1b = j.op1.next;
      const op2b = j.op2.prev;
      j.op1.next = j.op2;
      j.op2.prev = j.op1;
      op1b.prev = op2b;
      op2b.next = op1b;
      if (or1 === or2) {
        or1.isSweepRing = false;
        const or2New = this.newOutRec();
        or2New.hasRoundedPt = or1.hasRoundedPt;
        or2New.pts = op1b;
        let or2Bounds = null;
        if (this.usingPolytree && or1 === lastSplit)
          or2Bounds = this.fixOutRecPtsGetBounds(or2New);
        else
          this.fixOutRecPts(or2New);
        if (or1.pts.outrec === or2New) {
          or1.pts = j.op1;
          or1.pts.outrec = or1;
        }
        if (this.usingPolytree) {
          if (this.path1InsidePath2(or1.pts, or2New.pts, void 0, null, or2Bounds)) {
            [or2New.pts, or1.pts] = [or1.pts, or2New.pts];
            this.fixOutRecPts(or1);
            this.fixOutRecPts(or2New);
            or2New.owner = or1;
          } else if (this.path1InsidePath2(or2New.pts, or1.pts)) {
            or2New.owner = or1;
          } else {
            or2New.owner = or1.owner;
          }
          if (or1.splits === null)
            or1.splits = [];
          or1.splits.push(or2New.idx);
          lastSplit = or2New;
        } else {
          or2New.owner = or1;
        }
      } else {
        if (!or2.isSweepRing || or1.isSweepOuter !== or2.isSweepOuter)
          or1.isSweepRing = false;
        or2.isSweepRing = false;
        or2.pts = null;
        if (or2.hasRoundedPt)
          or1.hasRoundedPt = true;
        if (this.usingPolytree) {
          this.setOwner(or2, or1);
          this.moveSplits(or2, or1);
        } else {
          or2.owner = or1;
        }
      }
    }
  }
  fixOutRecPts(outrec) {
    let op = outrec.pts;
    do {
      op.outrec = outrec;
      op = op.next;
    } while (op !== outrec.pts);
  }
  fixOutRecPtsGetBounds(outrec) {
    let op = outrec.pts;
    let left = op.pt.x, top = op.pt.y, right = left, bottom = top;
    do {
      op.outrec = outrec;
      const x = op.pt.x, y = op.pt.y;
      if (x < left)
        left = x;
      else if (x > right)
        right = x;
      if (y < top)
        top = y;
      else if (y > bottom)
        bottom = y;
      op = op.next;
    } while (op !== outrec.pts);
    return { left, top, right, bottom };
  }
  // 'owner' is given only during PolyTree nesting, when op2 is owner.pts and
  // the ring no longer changes, so its cleaned path can be kept on the owner.
  // 'index', when given, is the owner's StripeIndex and locates points in op2.
  // 'bounds', when given, is op2's bounds: a point outside them is outside op2, which
  // pointInOpPolygon finds only after walking all of it.
  path1InsidePath2(op1, op2, owner, index = null, bounds = null) {
    let pip = PointInPolygonResult.IsOn;
    let op = op1;
    do {
      const pt = op.pt;
      switch (index !== null ? index.pointInPolygon(pt) : bounds !== null && (pt.x < bounds.left || pt.x > bounds.right || pt.y < bounds.top || pt.y > bounds.bottom) ? PointInPolygonResult.IsOutside : this.pointInOpPolygon(pt, op2)) {
        case PointInPolygonResult.IsOutside:
          if (pip === PointInPolygonResult.IsOutside)
            return false;
          pip = PointInPolygonResult.IsOutside;
          break;
        case PointInPolygonResult.IsInside:
          if (pip === PointInPolygonResult.IsInside)
            return true;
          pip = PointInPolygonResult.IsInside;
          break;
        default:
          break;
      }
      op = op.next;
    } while (op !== op1);
    const clean2 = owner !== void 0 ? this.ownerCleanPath(owner) : this.getCleanPath(op2);
    return InternalClipper.path2ContainsPath1(this.getCleanPath(op1), clean2);
  }
  // Cleaning a large owner once per touching hole dominated PolyTree nesting.
  ownerCleanPath(owner) {
    let path = owner.cleanPath;
    if (path === null) {
      path = this.getCleanPath(owner.pts);
      owner.cleanPath = path;
    }
    return path;
  }
  // path1InsidePath2 with a StripeIndex cached on the owner. Small owners are
  // located by brute force, so results match.
  path1InsideOwner(op1, owner) {
    if (owner.path.length <= this.pipIndexThreshold) {
      return this.path1InsidePath2(op1, owner.pts, owner);
    }
    let index = owner.pipIndex;
    if (index === null) {
      index = new StripeIndex();
      index.buildFromRing(owner.pts);
      owner.pipIndex = index;
    }
    return this.path1InsidePath2(op1, owner.pts, owner, index.empty ? null : index);
  }
  pointInOpPolygon(pt, op) {
    if (op === op.next || op.prev === op.next) {
      return PointInPolygonResult.IsOutside;
    }
    let op2 = op;
    do {
      if (op.pt.y !== pt.y)
        break;
      op = op.next;
    } while (op !== op2);
    if (op.pt.y === pt.y)
      return PointInPolygonResult.IsOutside;
    let isAbove = op.pt.y < pt.y;
    const startingAbove = isAbove;
    let val = 0;
    op2 = op.next;
    while (op2 !== op) {
      if (isAbove) {
        while (op2 !== op && op2.pt.y < pt.y)
          op2 = op2.next;
      } else {
        while (op2 !== op && op2.pt.y > pt.y)
          op2 = op2.next;
      }
      if (op2 === op)
        break;
      if (op2.pt.y === pt.y) {
        if (op2.pt.x === pt.x || op2.pt.y === op2.prev.pt.y && pt.x < op2.prev.pt.x !== pt.x < op2.pt.x)
          return PointInPolygonResult.IsOn;
        op2 = op2.next;
        if (op2 === op)
          break;
        continue;
      }
      if (op2.pt.x <= pt.x || op2.prev.pt.x <= pt.x) {
        if (op2.prev.pt.x < pt.x && op2.pt.x < pt.x) {
          val = 1 - val;
        } else {
          const d = InternalClipper.crossProductSign(op2.prev.pt, op2.pt, pt);
          if (d === 0)
            return PointInPolygonResult.IsOn;
          if (d < 0 === isAbove)
            val = 1 - val;
        }
      }
      isAbove = !isAbove;
      op2 = op2.next;
    }
    if (isAbove === startingAbove)
      return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
    {
      const d = InternalClipper.crossProductSign(op2.prev.pt, op2.pt, pt);
      if (d === 0)
        return PointInPolygonResult.IsOn;
      if (d < 0 === isAbove)
        val = 1 - val;
    }
    return val === 0 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside;
  }
  getCleanPath(op) {
    const result = [];
    let op2 = op;
    while (op2.next !== op && (op2.pt.x === op2.next.pt.x && op2.pt.x === op2.prev.pt.x || op2.pt.y === op2.next.pt.y && op2.pt.y === op2.prev.pt.y))
      op2 = op2.next;
    result.push(op2.pt);
    let prevOp = op2;
    op2 = op2.next;
    while (op2 !== op) {
      if ((op2.pt.x !== op2.next.pt.x || op2.pt.x !== prevOp.pt.x) && (op2.pt.y !== op2.next.pt.y || op2.pt.y !== prevOp.pt.y)) {
        result.push(op2.pt);
        prevOp = op2;
      }
      op2 = op2.next;
    }
    return result;
  }
  moveSplits(fromOr, toOr) {
    if (fromOr.splits === null)
      return;
    if (toOr.splits === null)
      toOr.splits = [];
    for (const i of fromOr.splits) {
      if (i !== toOr.idx) {
        toOr.splits.push(i);
      }
    }
    fromOr.splits = null;
  }
  buildIntersectList(topY) {
    if (this.actives?.nextInAEL === null)
      return false;
    if (!this.adjustCurrXAndFindSelWindows(topY)) {
      this.curXValidAtTop = true;
      return false;
    }
    const selLo = this.selLo, selHi = this.selHi, selFirst = this.selFirst, selOrder = this.selOrder;
    let windows = selLo.length;
    for (let n = selOrder.length, end = selHi[windows - 1]; n < end; n++)
      selOrder.push(selFirst[0]);
    for (let k = 0; k < windows; k++) {
      let ae = selFirst[k];
      for (let i = selLo[k], hi = selHi[k]; i < hi; i++, ae = ae.nextInAEL)
        selOrder[i] = ae;
    }
    for (let half = 1; windows > 0; half *= 2) {
      const block = half * 2;
      let kept = 0;
      for (let k = 0; k < windows; k++) {
        const lo = selLo[k], hi = selHi[k];
        let mid = Math.floor(lo / block) * block + half;
        if (mid <= lo)
          mid += block;
        for (; mid < hi; mid += block) {
          this.mergeSelRange(mid - half > lo ? mid - half : lo, mid, mid + half < hi ? mid + half : hi, topY);
        }
        if (Math.floor(lo / block) !== Math.floor((hi - 1) / block)) {
          selLo[kept] = lo;
          selHi[kept++] = hi;
        }
      }
      windows = kept;
    }
    return this.intersectList.length > 0;
  }
  // Merges the sorted ranges [lo, mid) and [mid, hi) of selOrder in place. An edge taken from the right range
  // intersects every edge it passes, nearest first.
  mergeSelRange(lo, mid, hi, topY) {
    const sel = this.selOrder;
    if (sel[mid - 1].curX <= sel[mid].curX)
      return;
    while (lo < mid && mid < hi) {
      const right = sel[mid];
      if (right.curX < sel[lo].curX) {
        for (let i = mid; i > lo; i--) {
          this.addNewIntersectNode(sel[i - 1], right, topY);
          sel[i] = sel[i - 1];
        }
        sel[lo] = right;
        mid++;
      }
      lo++;
    }
  }
  // e, at AEL position i, is left of maxX, the largest curX before it. Grows or starts the window that ends at e so
  // that it holds every earlier edge further right, merging the windows it reaches.
  addToSelWindow(e, i, maxX) {
    const selLo = this.selLo, selHi = this.selHi, selMaxX = this.selMaxX, selFirst = this.selFirst;
    const x = e.curX;
    let lo = i;
    let first = e;
    for (; ; ) {
      const last = selLo.length - 1;
      const base = last < 0 ? 0 : selHi[last];
      for (let prev = first.prevInAEL; lo > base && prev.curX > x; prev = prev.prevInAEL) {
        first = prev;
        lo--;
      }
      if (lo > base || last < 0 || selMaxX[last] <= x)
        break;
      lo = selLo[last];
      first = selFirst[last];
      selLo.pop();
      selHi.pop();
      selMaxX.pop();
      selFirst.pop();
    }
    selLo.push(lo);
    selHi.push(i + 1);
    selMaxX.push(maxX);
    selFirst.push(first);
  }
  processIntersectList() {
    this.intersectList.sort(compareIntersectNodes);
    const hasZ = this.zCallbackInternal !== void 0;
    for (let i = 0; i < this.intersectList.length; ++i) {
      if (!this.edgesAdjacentInAEL(this.intersectList[i])) {
        let j = i + 1;
        while (!this.edgesAdjacentInAEL(this.intersectList[j]))
          j++;
        [this.intersectList[j], this.intersectList[i]] = [this.intersectList[i], this.intersectList[j]];
      }
      const node = this.intersectList[i];
      if (hasZ)
        this.collectCrossingOps = true;
      this.intersectEdges(node.edge1, node.edge2, node.pt);
      this.swapPositionsInAEL(node.edge1, node.edge2);
      node.edge1.curX = node.pt.x;
      node.edge2.curX = node.pt.x;
      this.checkJoinLeft(node.edge2, node.pt, true);
      this.checkJoinRight(node.edge1, node.pt, true);
      if (hasZ)
        this.setCrossingZ(node.edge1, node.edge2, node.pt);
    }
  }
  edgesAdjacentInAEL(inode) {
    return inode.edge1.nextInAEL === inode.edge2 || inode.edge1.prevInAEL === inode.edge2;
  }
  // Returns true if the edges are out of order by curX at topY (i.e. at least one
  // intersection exists within this scanbeam).
  adjustCurrXAndFindSelWindows(topY) {
    this.selLo.length = 0;
    this.selHi.length = 0;
    this.selMaxX.length = 0;
    this.selFirst.length = 0;
    let ae = this.actives;
    let tail = null;
    this.topEdges = null;
    let maxX = Number.NEGATIVE_INFINITY;
    let i = 0;
    while (ae !== null) {
      let x;
      if (topY === ae.top.y) {
        x = ae.top.x;
        ae.nextAtTop = null;
        if (tail === null)
          this.topEdges = ae;
        else
          tail.nextAtTop = ae;
        tail = ae;
      } else {
        x = ae.bot.x + InternalClipper.roundToEven(ae.dx * (topY - ae.bot.y));
      }
      ae.curX = x;
      if (x < maxX)
        this.addToSelWindow(ae, i, maxX);
      else
        maxX = x;
      ae = ae.nextInAEL;
      i++;
    }
    return this.selLo.length > 0;
  }
  doMaxima(ae) {
    const prevE = ae.prevInAEL;
    let nextE = ae.nextInAEL;
    if (_ClipperBase.isOpenEnd(ae)) {
      if (_ClipperBase.isHotEdge(ae))
        this.addOutPt(ae, ae.top);
      if (_ClipperBase.isHorizontal(ae))
        return nextE;
      if (_ClipperBase.isHotEdge(ae)) {
        if (_ClipperBase.isFront(ae)) {
          ae.outrec.frontEdge = null;
        } else {
          ae.outrec.backEdge = null;
        }
        ae.outrec = null;
      }
      this.deleteFromAEL(ae);
      return nextE;
    }
    const maxPair = _ClipperBase.getMaximaPair(ae);
    if (maxPair === null)
      return nextE;
    if (this.isJoined(ae))
      this.split(ae, ae.top);
    if (this.isJoined(maxPair))
      this.split(maxPair, maxPair.top);
    while (nextE !== maxPair) {
      this.intersectEdges(ae, nextE, ae.top);
      this.swapPositionsInAEL(ae, nextE);
      nextE = ae.nextInAEL;
    }
    if (_ClipperBase.isOpen(ae)) {
      if (_ClipperBase.isHotEdge(ae)) {
        this.addLocalMaxPoly(ae, maxPair, ae.top);
      }
      this.deleteFromAEL(maxPair);
      this.deleteFromAEL(ae);
      return prevE !== null ? prevE.nextInAEL : this.actives;
    }
    if (_ClipperBase.isHotEdge(ae)) {
      this.addLocalMaxPoly(ae, maxPair, ae.top);
    }
    this.deleteFromAEL(ae);
    this.deleteFromAEL(maxPair);
    return prevE !== null ? prevE.nextInAEL : this.actives;
  }
  updateEdgeIntoAEL(ae) {
    ae.bot = ae.top;
    ae.vertexTop = _ClipperBase.nextVertex(ae);
    ae.top = ae.vertexTop.pt;
    ae.curX = ae.bot.x;
    _ClipperBase.setDx(ae);
    if (this.isJoined(ae))
      this.split(ae, ae.bot);
    if (_ClipperBase.isHorizontal(ae)) {
      if (!this.hasOpenPaths) {
        this.trimHorz(ae, this.preserveCollinear);
      } else if (!_ClipperBase.isOpen(ae)) {
        this.trimHorz(ae, this.preserveCollinear);
      }
      return;
    }
    this.insertScanline(ae.top.y);
    const bot = ae.bot;
    let prev = ae.prevInAEL;
    while (prev !== null && prev.bot.x === bot.x && prev.bot.y === bot.y && !_ClipperBase.isHorizontal(prev) && InternalClipper.crossProductSign(prev.top, bot, ae.top) > 0) {
      this.intersectEdges(prev, ae, bot);
      this.swapPositionsInAEL(prev, ae);
      prev = ae.prevInAEL;
    }
    let next = ae.nextInAEL;
    while (next !== null && next.bot.x === bot.x && next.bot.y === bot.y && !_ClipperBase.isHorizontal(next) && InternalClipper.crossProductSign(next.top, bot, ae.top) < 0) {
      this.intersectEdges(ae, next, bot);
      this.swapPositionsInAEL(ae, next);
      next = ae.nextInAEL;
    }
    this.checkJoinLeft(ae, ae.bot);
    this.checkJoinRight(ae, ae.bot, true);
  }
  trimHorz(horzEdge, preserveCollinear) {
    let wasTrimmed = false;
    let pt = _ClipperBase.nextVertex(horzEdge).pt;
    while (pt.y === horzEdge.top.y) {
      if (preserveCollinear && pt.x < horzEdge.top.x !== horzEdge.bot.x < horzEdge.top.x) {
        break;
      }
      horzEdge.vertexTop = _ClipperBase.nextVertex(horzEdge);
      horzEdge.top = pt;
      wasTrimmed = true;
      if (_ClipperBase.isMaximaVertex(horzEdge.vertexTop))
        break;
      pt = _ClipperBase.nextVertex(horzEdge).pt;
    }
    if (wasTrimmed)
      _ClipperBase.setDx(horzEdge);
  }
  addToHorzSegList(op) {
    if (op.outrec.isOpen)
      return;
    this.horzSegList.push(new HorzSegment(op));
  }
  addNewIntersectNode(ae1, ae2, topY) {
    let ip = InternalClipper.getLineIntersectPt(ae1.bot, ae1.top, ae2.bot, ae2.top);
    if (ip === null) {
      ip = { x: ae1.curX, y: topY };
    }
    if (ip.y > this.currentBotY || ip.y < topY) {
      const absDx1 = Math.abs(ae1.dx);
      const absDx2 = Math.abs(ae2.dx);
      if (absDx1 > 100 || absDx2 > 100) {
        const ae = absDx1 > absDx2 ? ae1 : ae2;
        const botY = this.currentBotY;
        ip = InternalClipper.getClosestPtOnSegment(ip, { x: _ClipperBase.topX(ae, botY), y: botY }, { x: _ClipperBase.topX(ae, topY), y: topY });
        if (ip.y < topY)
          ip.y = topY;
        else if (ip.y > botY)
          ip.y = botY;
      } else {
        if (ip.y < topY)
          ip.y = topY;
        else
          ip.y = this.currentBotY;
        if (absDx1 < absDx2)
          ip.x = _ClipperBase.topX(ae1, ip.y);
        else
          ip.x = _ClipperBase.topX(ae2, ip.y);
      }
    }
    const node = createIntersectNode(ip, ae1, ae2);
    this.intersectList.push(node);
  }
  getCurrYMaximaVertexOpen(ae) {
    let result = ae.vertexTop;
    if (ae.windDx > 0) {
      while (result.next.pt.y === result.pt.y && (result.flags & (VertexFlags.OpenEnd | VertexFlags.LocalMax)) === VertexFlags.None)
        result = result.next;
    } else {
      while (result.prev.pt.y === result.pt.y && (result.flags & (VertexFlags.OpenEnd | VertexFlags.LocalMax)) === VertexFlags.None)
        result = result.prev;
    }
    if (!_ClipperBase.isMaximaVertex(result))
      result = null;
    return result;
  }
  getCurrYMaximaVertex(ae) {
    let result = ae.vertexTop;
    if (ae.windDx > 0) {
      while (result.next.pt.y === result.pt.y)
        result = result.next;
    } else {
      while (result.prev.pt.y === result.pt.y)
        result = result.prev;
    }
    if (!_ClipperBase.isMaximaVertex(result))
      result = null;
    return result;
  }
  // Returns the sweep direction and writes the horizontal's X bounds to
  // horzLeft/horzRight (the C# 'out' parameters), avoiding a result object
  // allocation per call.
  resetHorzDirection(horz, vertexMax) {
    if (horz.bot.x === horz.top.x) {
      this.horzLeft = horz.curX;
      this.horzRight = horz.curX;
      let ae = horz.nextInAEL;
      while (ae !== null && ae.vertexTop !== vertexMax)
        ae = ae.nextInAEL;
      return ae !== null;
    }
    if (horz.curX < horz.top.x) {
      this.horzLeft = horz.curX;
      this.horzRight = horz.top.x;
      return true;
    } else {
      this.horzLeft = horz.top.x;
      this.horzRight = horz.curX;
      return false;
    }
  }
  getLastOp(hotEdge) {
    const outrec = hotEdge.outrec;
    return hotEdge === outrec.frontEdge ? outrec.pts : outrec.pts.next;
  }
  // C++ always starts the search from the first edge: joined edges are kept together even out of curX order, so a
  // later starting point can skip the right place.
  // TS: finger is the left bound inserted just before ae at the same y. The scan resumes there when it and its
  // predecessor lie strictly left of ae, since only a skipped join partner can precede the finger with a larger curX
  insertLeftEdge(ae, finger) {
    if (this.actives === null) {
      ae.prevInAEL = null;
      ae.nextInAEL = null;
      this.actives = ae;
    } else if (!this.isValidAelOrder(this.actives, ae)) {
      ae.prevInAEL = null;
      ae.nextInAEL = this.actives;
      this.actives.prevInAEL = ae;
      this.actives = ae;
    } else {
      let ae2 = this.actives;
      if (finger !== null && finger.curX < ae.curX && (finger.prevInAEL === null || finger.prevInAEL.curX < ae.curX))
        ae2 = finger;
      while (ae2.nextInAEL !== null && this.isValidAelOrder(ae2.nextInAEL, ae)) {
        ae2 = ae2.nextInAEL;
      }
      if (ae2.joinWith === JoinWith.Right)
        ae2 = ae2.nextInAEL;
      ae.nextInAEL = ae2.nextInAEL;
      if (ae2.nextInAEL !== null)
        ae2.nextInAEL.prevInAEL = ae;
      ae.prevInAEL = ae2;
      ae2.nextInAEL = ae;
    }
  }
  insertRightEdge(ae1, ae2) {
    ae2.nextInAEL = ae1.nextInAEL;
    if (ae1.nextInAEL !== null)
      ae1.nextInAEL.prevInAEL = ae2;
    ae2.prevInAEL = ae1;
    ae1.nextInAEL = ae2;
  }
  setWindCountForOpenPathEdge(ae) {
    let ae2 = this.actives;
    if (this.fillrule === FillRule.EvenOdd) {
      let cnt1 = 0, cnt2 = 0;
      while (ae2 !== ae) {
        if (_ClipperBase.getPolyType(ae2) === PathType.Clip) {
          cnt2++;
        } else if (!_ClipperBase.isOpen(ae2)) {
          cnt1++;
        }
        ae2 = ae2.nextInAEL;
      }
      ae.windCount = _ClipperBase.isOdd(cnt1) ? 1 : 0;
      ae.windCount2 = _ClipperBase.isOdd(cnt2) ? 1 : 0;
    } else {
      while (ae2 !== ae) {
        if (_ClipperBase.getPolyType(ae2) === PathType.Clip) {
          ae.windCount2 += ae2.windDx;
        } else if (!_ClipperBase.isOpen(ae2)) {
          ae.windCount += ae2.windDx;
        }
        ae2 = ae2.nextInAEL;
      }
    }
  }
  setWindCountForClosedPathEdge(ae) {
    let ae2 = ae.prevInAEL;
    const pt = _ClipperBase.getPolyType(ae);
    if (!this.hasOpenPaths) {
      while (ae2 !== null && _ClipperBase.getPolyType(ae2) !== pt)
        ae2 = ae2.prevInAEL;
      if (ae2 === null) {
        ae.windCount = ae.windDx;
        ae2 = this.actives;
      } else if (this.fillrule === FillRule.EvenOdd) {
        ae.windCount = ae.windDx;
        ae.windCount2 = ae2.windCount2;
        ae2 = ae2.nextInAEL;
      } else {
        if (ae2.windCount * ae2.windDx < 0) {
          if (Math.abs(ae2.windCount) > 1) {
            if (ae2.windDx * ae.windDx < 0) {
              ae.windCount = ae2.windCount;
            } else {
              ae.windCount = ae2.windCount + ae.windDx;
            }
          } else {
            ae.windCount = ae.windDx;
          }
        } else {
          if (ae2.windDx * ae.windDx < 0) {
            ae.windCount = ae2.windCount;
          } else {
            ae.windCount = ae2.windCount + ae.windDx;
          }
        }
        ae.windCount2 = ae2.windCount2;
        ae2 = ae2.nextInAEL;
      }
      if (this.fillrule === FillRule.EvenOdd) {
        while (ae2 !== ae) {
          if (_ClipperBase.getPolyType(ae2) !== pt) {
            ae.windCount2 = ae.windCount2 === 0 ? 1 : 0;
          }
          ae2 = ae2.nextInAEL;
        }
      } else {
        while (ae2 !== ae) {
          if (_ClipperBase.getPolyType(ae2) !== pt) {
            ae.windCount2 += ae2.windDx;
          }
          ae2 = ae2.nextInAEL;
        }
      }
      return;
    }
    while (ae2 !== null && (_ClipperBase.getPolyType(ae2) !== pt || _ClipperBase.isOpen(ae2)))
      ae2 = ae2.prevInAEL;
    if (ae2 === null) {
      ae.windCount = ae.windDx;
      ae2 = this.actives;
    } else if (this.fillrule === FillRule.EvenOdd) {
      ae.windCount = ae.windDx;
      ae.windCount2 = ae2.windCount2;
      ae2 = ae2.nextInAEL;
    } else {
      if (ae2.windCount * ae2.windDx < 0) {
        if (Math.abs(ae2.windCount) > 1) {
          if (ae2.windDx * ae.windDx < 0) {
            ae.windCount = ae2.windCount;
          } else {
            ae.windCount = ae2.windCount + ae.windDx;
          }
        } else {
          ae.windCount = _ClipperBase.isOpen(ae) ? 1 : ae.windDx;
        }
      } else {
        if (ae2.windDx * ae.windDx < 0) {
          ae.windCount = ae2.windCount;
        } else {
          ae.windCount = ae2.windCount + ae.windDx;
        }
      }
      ae.windCount2 = ae2.windCount2;
      ae2 = ae2.nextInAEL;
    }
    if (this.fillrule === FillRule.EvenOdd) {
      while (ae2 !== ae) {
        if (_ClipperBase.getPolyType(ae2) !== pt && !_ClipperBase.isOpen(ae2)) {
          ae.windCount2 = ae.windCount2 === 0 ? 1 : 0;
        }
        ae2 = ae2.nextInAEL;
      }
    } else {
      while (ae2 !== ae) {
        if (_ClipperBase.getPolyType(ae2) !== pt && !_ClipperBase.isOpen(ae2)) {
          ae.windCount2 += ae2.windDx;
        }
        ae2 = ae2.nextInAEL;
      }
    }
  }
  isContributingOpen(ae) {
    let isInClip, isInSubj;
    switch (this.fillrule) {
      case FillRule.Positive:
        isInSubj = ae.windCount > 0;
        isInClip = ae.windCount2 > 0;
        break;
      case FillRule.Negative:
        isInSubj = ae.windCount < 0;
        isInClip = ae.windCount2 < 0;
        break;
      default:
        isInSubj = ae.windCount !== 0;
        isInClip = ae.windCount2 !== 0;
        break;
    }
    switch (this.cliptype) {
      case ClipType.Intersection:
        return isInClip;
      case ClipType.Union:
        return !isInSubj && !isInClip;
      default:
        return !isInClip;
    }
  }
  isContributingClosed(ae) {
    switch (this.fillrule) {
      case FillRule.Positive:
        if (ae.windCount !== 1)
          return false;
        break;
      case FillRule.Negative:
        if (ae.windCount !== -1)
          return false;
        break;
      case FillRule.NonZero:
        if (Math.abs(ae.windCount) !== 1)
          return false;
        break;
    }
    switch (this.cliptype) {
      case ClipType.Intersection:
        return this.fillrule === FillRule.Positive ? ae.windCount2 > 0 : this.fillrule === FillRule.Negative ? ae.windCount2 < 0 : ae.windCount2 !== 0;
      case ClipType.Union:
        return this.fillrule === FillRule.Positive ? ae.windCount2 <= 0 : this.fillrule === FillRule.Negative ? ae.windCount2 >= 0 : ae.windCount2 === 0;
      case ClipType.Difference: {
        const result = this.fillrule === FillRule.Positive ? ae.windCount2 <= 0 : this.fillrule === FillRule.Negative ? ae.windCount2 >= 0 : ae.windCount2 === 0;
        return _ClipperBase.getPolyType(ae) === PathType.Subject ? result : !result;
      }
      case ClipType.Xor:
        return true;
      // XOr is always contributing unless open
      default:
        return false;
    }
  }
  addLocalMinPoly(ae1, ae2, pt, isNew = false) {
    const outrec = this.newOutRec();
    ae1.outrec = outrec;
    ae2.outrec = outrec;
    if (_ClipperBase.isOpen(ae1)) {
      outrec.owner = null;
      outrec.isOpen = true;
      if (ae1.windDx > 0) {
        this.setSides(outrec, ae1, ae2);
      } else {
        this.setSides(outrec, ae2, ae1);
      }
    } else {
      outrec.isOpen = false;
      const prevHotEdge = _ClipperBase.getPrevHotEdge(ae1);
      if (prevHotEdge !== null) {
        if (this.usingPolytree) {
          this.setOwner(outrec, prevHotEdge.outrec, true);
        }
        outrec.owner = prevHotEdge.outrec;
        if (this.outrecIsAscending(prevHotEdge) === isNew) {
          this.setSides(outrec, ae2, ae1);
        } else {
          this.setSides(outrec, ae1, ae2);
        }
      } else {
        outrec.owner = null;
        if (isNew) {
          this.setSides(outrec, ae1, ae2);
        } else {
          this.setSides(outrec, ae2, ae1);
        }
      }
    }
    const op = new OutPt(pt, outrec);
    outrec.pts = op;
    return op;
  }
  outrecIsAscending(hotEdge) {
    return hotEdge === hotEdge.outrec.frontEdge;
  }
  newOutRec() {
    const result = new OutRec();
    result.idx = this.outrecList.length;
    this.outrecList.push(result);
    return result;
  }
  startOpenPath(ae, pt) {
    const outrec = this.newOutRec();
    outrec.isOpen = true;
    if (ae.windDx > 0) {
      outrec.frontEdge = ae;
      outrec.backEdge = null;
    } else {
      outrec.frontEdge = null;
      outrec.backEdge = ae;
    }
    ae.outrec = outrec;
    const op = new OutPt(pt, outrec);
    outrec.pts = op;
    return op;
  }
  checkJoinLeft(ae, pt, checkCurrX = false) {
    const prev = ae.prevInAEL;
    if (prev === null)
      return;
    if (!checkCurrX && ae.curX !== prev.curX)
      return;
    if (!_ClipperBase.isHotEdge(ae) || !_ClipperBase.isHotEdge(prev) || _ClipperBase.isHorizontal(ae) || _ClipperBase.isHorizontal(prev) || _ClipperBase.isOpen(ae) || _ClipperBase.isOpen(prev))
      return;
    if ((pt.y < ae.top.y + 2 || pt.y < prev.top.y + 2) && // avoid trivial joins
    (ae.bot.y > pt.y || prev.bot.y > pt.y))
      return;
    if (checkCurrX) {
      if (this.perpendicDistFromLineSqrdGreaterThan(pt, prev.bot, prev.top, 1, 4))
        return;
    }
    if (!InternalClipper.isCollinear(ae.top, pt, prev.top))
      return;
    this.joinEdges(ae, prev, ae, pt);
  }
  // Joins left and right, neighbours in the AEL, at pt, for the join check on ae.
  // Kept out of the join checks so that they stay small enough to inline.
  joinEdges(ae, left, right, pt) {
    const other = ae === left ? right : left;
    if (pt.x === ae.bot.x && pt.y === ae.bot.y && !InternalClipper.isCollinear(other.bot, pt, other.top))
      return;
    this.noteRoundedPt(left, right, pt);
    if (left.outrec !== right.outrec && _ClipperBase.isFront(left)) {
      const op = this.addOutPt(ae, pt);
      if (this.collectCrossingOps)
        this.crossingOps.push(op);
    }
    if (left.outrec.idx === right.outrec.idx) {
      const op = this.addLocalMaxPoly(left, right, pt);
      if (this.collectCrossingOps && op !== null)
        this.crossingOps.push(op);
    } else if (left.outrec.idx < right.outrec.idx) {
      this.joinOutrecPaths(left, right);
    } else {
      this.joinOutrecPaths(right, left);
    }
    left.joinWith = JoinWith.Right;
    right.joinWith = JoinWith.Left;
  }
  checkJoinRight(ae, pt, checkCurrX = false) {
    const next = ae.nextInAEL;
    if (next === null)
      return;
    if (!checkCurrX && ae.curX !== next.curX)
      return;
    if (!_ClipperBase.isHotEdge(ae) || !_ClipperBase.isHotEdge(next) || _ClipperBase.isHorizontal(ae) || _ClipperBase.isHorizontal(next) || _ClipperBase.isOpen(ae) || _ClipperBase.isOpen(next))
      return;
    if ((pt.y < ae.top.y + 2 || pt.y < next.top.y + 2) && // avoid trivial joins
    (ae.bot.y > pt.y || next.bot.y > pt.y))
      return;
    if (checkCurrX) {
      if (this.perpendicDistFromLineSqrdGreaterThan(pt, next.bot, next.top, 7, 20))
        return;
    }
    if (!InternalClipper.isCollinear(ae.top, pt, next.top))
      return;
    this.joinEdges(ae, ae, next, pt);
  }
  // true when the squared distance of pt from the line exceeds limitNum / limitDen
  perpendicDistFromLineSqrdGreaterThan(pt, line1, line2, limitNum, limitDen) {
    const limit = limitNum / limitDen;
    const a = pt.x - line1.x;
    const b = pt.y - line1.y;
    const c = line2.x - line1.x;
    const d = line2.y - line1.y;
    if (c === 0 && d === 0)
      return false;
    const maxCoord = InternalClipper.maxCoordForSafeCrossSq;
    if (Math.abs(a) < maxCoord && Math.abs(b) < maxCoord && Math.abs(c) < maxCoord && Math.abs(d) < maxCoord) {
      const cross2 = a * d - c * b;
      return cross2 * cross2 / (c * c + d * d) > limit;
    }
    const crossD = InternalClipper.crossProduct(line1, pt, line2);
    const crossSqD = crossD * crossD;
    const scaled = limit * (c * c + d * d);
    if (crossSqD > scaled * 1.000000000001)
      return true;
    if (crossSqD < scaled * 0.999999999999)
      return false;
    if (Number.isSafeInteger(a) && Number.isSafeInteger(b) && Number.isSafeInteger(c) && Number.isSafeInteger(d)) {
      const cross2 = BigInt(a) * BigInt(d) - BigInt(c) * BigInt(b);
      const crossSq = cross2 * cross2;
      const denom = BigInt(c) * BigInt(c) + BigInt(d) * BigInt(d);
      return BigInt(limitDen) * crossSq > BigInt(limitNum) * denom;
    }
    const cross = a * d - c * b;
    return cross * cross / (c * c + d * d) > limit;
  }
  intersectEdges(ae1, ae2, pt) {
    let resultOp;
    if (this.hasOpenPaths && (_ClipperBase.isOpen(ae1) || _ClipperBase.isOpen(ae2))) {
      if (_ClipperBase.isOpen(ae1) && _ClipperBase.isOpen(ae2))
        return;
      if (_ClipperBase.isOpen(ae2)) {
        const tmp = ae1;
        ae1 = ae2;
        ae2 = tmp;
      }
      if (this.isJoined(ae2))
        this.split(ae2, pt);
      if (this.cliptype === ClipType.Union) {
        if (!_ClipperBase.isHotEdge(ae2))
          return;
      } else if (ae2.localMin.polytype === PathType.Subject)
        return;
      switch (this.fillrule) {
        case FillRule.Positive:
          if (ae2.windCount !== 1)
            return;
          break;
        case FillRule.Negative:
          if (ae2.windCount !== -1)
            return;
          break;
        default:
          if (Math.abs(ae2.windCount) !== 1)
            return;
          break;
      }
      if (_ClipperBase.isHotEdge(ae1)) {
        resultOp = this.addOutPt(ae1, pt);
        this.setZ(ae1, ae2, resultOp);
        if (_ClipperBase.isFront(ae1)) {
          ae1.outrec.frontEdge = null;
        } else {
          ae1.outrec.backEdge = null;
        }
        ae1.outrec = null;
      } else if (pt.x === ae1.localMin.vertex.pt.x && pt.y === ae1.localMin.vertex.pt.y && !_ClipperBase.isOpenEndVertex(ae1.localMin.vertex)) {
        const ae3 = this.findEdgeWithMatchingLocMin(ae1);
        if (ae3 !== null && _ClipperBase.isHotEdge(ae3)) {
          ae1.outrec = ae3.outrec;
          if (ae1.windDx > 0) {
            this.setSides(ae3.outrec, ae1, ae3);
          } else {
            this.setSides(ae3.outrec, ae3, ae1);
          }
          return;
        }
        resultOp = this.startOpenPath(ae1, pt);
      } else {
        resultOp = this.startOpenPath(ae1, pt);
      }
      this.setZ(ae1, ae2, resultOp);
      return;
    }
    if (this.isJoined(ae1))
      this.split(ae1, pt);
    if (this.isJoined(ae2))
      this.split(ae2, pt);
    let oldE1WindCount, oldE2WindCount;
    if (ae1.localMin.polytype === ae2.localMin.polytype) {
      if (this.fillrule === FillRule.EvenOdd) {
        oldE1WindCount = ae1.windCount;
        ae1.windCount = ae2.windCount;
        ae2.windCount = oldE1WindCount;
      } else {
        if (ae1.windCount + ae2.windDx === 0) {
          ae1.windCount = -ae1.windCount;
        } else {
          ae1.windCount += ae2.windDx;
        }
        if (ae2.windCount - ae1.windDx === 0) {
          ae2.windCount = -ae2.windCount;
        } else {
          ae2.windCount -= ae1.windDx;
        }
      }
    } else {
      if (this.fillrule !== FillRule.EvenOdd) {
        ae1.windCount2 += ae2.windDx;
      } else {
        ae1.windCount2 = ae1.windCount2 === 0 ? 1 : 0;
      }
      if (this.fillrule !== FillRule.EvenOdd) {
        ae2.windCount2 -= ae1.windDx;
      } else {
        ae2.windCount2 = ae2.windCount2 === 0 ? 1 : 0;
      }
    }
    switch (this.fillrule) {
      case FillRule.Positive:
        oldE1WindCount = ae1.windCount;
        oldE2WindCount = ae2.windCount;
        break;
      case FillRule.Negative:
        oldE1WindCount = -ae1.windCount;
        oldE2WindCount = -ae2.windCount;
        break;
      default:
        oldE1WindCount = Math.abs(ae1.windCount);
        oldE2WindCount = Math.abs(ae2.windCount);
        break;
    }
    const e1WindCountIs0or1 = oldE1WindCount === 0 || oldE1WindCount === 1;
    const e2WindCountIs0or1 = oldE2WindCount === 0 || oldE2WindCount === 1;
    if (!_ClipperBase.isHotEdge(ae1) && !e1WindCountIs0or1 || !_ClipperBase.isHotEdge(ae2) && !e2WindCountIs0or1)
      return;
    this.noteRoundedPt(ae1, ae2, pt);
    if (_ClipperBase.isHotEdge(ae1) && _ClipperBase.isHotEdge(ae2)) {
      if (oldE1WindCount !== 0 && oldE1WindCount !== 1 || oldE2WindCount !== 0 && oldE2WindCount !== 1 || ae1.localMin.polytype !== ae2.localMin.polytype && this.cliptype !== ClipType.Xor) {
        resultOp = this.addLocalMaxPoly(ae1, ae2, pt);
        if (resultOp)
          this.setZ(ae1, ae2, resultOp);
      } else if (_ClipperBase.isFront(ae1) || ae1.outrec === ae2.outrec) {
        resultOp = this.addLocalMaxPoly(ae1, ae2, pt);
        if (resultOp)
          this.setZ(ae1, ae2, resultOp);
        const op2 = this.addLocalMinPoly(ae1, ae2, pt);
        this.noteRoundedPt(ae1, ae2, pt);
        this.setZ(ae1, ae2, op2);
      } else {
        resultOp = this.addOutPt(ae1, pt);
        this.setZ(ae1, ae2, resultOp);
        const op2 = this.addOutPt(ae2, pt);
        this.setZ(ae1, ae2, op2);
        this.swapOutrecs(ae1, ae2);
      }
    } else if (_ClipperBase.isHotEdge(ae1)) {
      resultOp = this.addOutPt(ae1, pt);
      this.setZ(ae1, ae2, resultOp);
      this.swapOutrecs(ae1, ae2);
    } else if (_ClipperBase.isHotEdge(ae2)) {
      resultOp = this.addOutPt(ae2, pt);
      this.setZ(ae1, ae2, resultOp);
      this.swapOutrecs(ae1, ae2);
    } else {
      let e1Wc2, e2Wc2;
      switch (this.fillrule) {
        case FillRule.Positive:
          e1Wc2 = ae1.windCount2;
          e2Wc2 = ae2.windCount2;
          break;
        case FillRule.Negative:
          e1Wc2 = -ae1.windCount2;
          e2Wc2 = -ae2.windCount2;
          break;
        default:
          e1Wc2 = Math.abs(ae1.windCount2);
          e2Wc2 = Math.abs(ae2.windCount2);
          break;
      }
      if (!_ClipperBase.isSamePolyType(ae1, ae2)) {
        resultOp = this.addLocalMinPoly(ae1, ae2, pt);
        this.setZ(ae1, ae2, resultOp);
      } else if (oldE1WindCount === 1 && oldE2WindCount === 1) {
        resultOp = null;
        switch (this.cliptype) {
          case ClipType.Union:
            if (!(e1Wc2 <= 0 && e2Wc2 <= 0))
              return;
            resultOp = this.addLocalMinPoly(ae1, ae2, pt);
            break;
          case ClipType.Difference:
            if (_ClipperBase.getPolyType(ae1) === PathType.Clip && e1Wc2 > 0 && e2Wc2 > 0 || _ClipperBase.getPolyType(ae1) === PathType.Subject && e1Wc2 <= 0 && e2Wc2 <= 0) {
              resultOp = this.addLocalMinPoly(ae1, ae2, pt);
            }
            break;
          case ClipType.Xor:
            resultOp = this.addLocalMinPoly(ae1, ae2, pt);
            break;
          default:
            if (e1Wc2 <= 0 || e2Wc2 <= 0)
              return;
            resultOp = this.addLocalMinPoly(ae1, ae2, pt);
            break;
        }
        if (resultOp)
          this.setZ(ae1, ae2, resultOp);
      }
      this.noteRoundedPt(ae1, ae2, pt);
    }
  }
  // TS: marks the two edges' rings when pt, which they take as a point of both edges, isn't exactly on both.
  // Called wherever a ring takes a point other than its edge's own vertex
  noteRoundedPt(ae1, ae2, pt) {
    const or1 = ae1.outrec;
    const or2 = ae2.outrec;
    if ((or1 === null || or1.hasRoundedPt) && (or2 === null || or2.hasRoundedPt))
      return;
    if (InternalClipper.isCollinear(ae1.bot, pt, ae1.top) && InternalClipper.isCollinear(ae2.bot, pt, ae2.top))
      return;
    if (or1 !== null)
      or1.hasRoundedPt = true;
    if (or2 !== null)
      or2.hasRoundedPt = true;
  }
  swapPositionsInAEL(ae1, ae2) {
    const next = ae2.nextInAEL;
    if (next !== null)
      next.prevInAEL = ae1;
    const prev = ae1.prevInAEL;
    if (prev !== null)
      prev.nextInAEL = ae2;
    ae2.prevInAEL = prev;
    ae2.nextInAEL = ae1;
    ae1.prevInAEL = ae2;
    ae1.nextInAEL = next;
    if (ae2.prevInAEL === null)
      this.actives = ae2;
  }
  isValidAelOrder(resident, newcomer) {
    if (newcomer.curX !== resident.curX) {
      return newcomer.curX > resident.curX;
    }
    const d = InternalClipper.crossProductSign(resident.top, newcomer.bot, newcomer.top);
    if (d !== 0)
      return d < 0;
    if (!_ClipperBase.isMaximaEdge(resident) && resident.top.y > newcomer.top.y) {
      return InternalClipper.crossProductSign(newcomer.bot, resident.top, _ClipperBase.nextVertex(resident).pt) <= 0;
    }
    if (!_ClipperBase.isMaximaEdge(newcomer) && newcomer.top.y > resident.top.y) {
      return InternalClipper.crossProductSign(newcomer.bot, newcomer.top, _ClipperBase.nextVertex(newcomer).pt) >= 0;
    }
    const y = newcomer.bot.y;
    const newcomerIsLeft = newcomer.isLeftBound;
    if (resident.bot.y !== y || resident.localMin.vertex.pt.y !== y) {
      return newcomer.isLeftBound;
    }
    if (resident.isLeftBound !== newcomerIsLeft) {
      return newcomerIsLeft;
    }
    if (InternalClipper.isCollinear(_ClipperBase.prevPrevVertex(resident).pt, resident.bot, resident.top))
      return true;
    return InternalClipper.crossProductSign(_ClipperBase.prevPrevVertex(resident).pt, newcomer.bot, _ClipperBase.prevPrevVertex(newcomer).pt) > 0 === newcomerIsLeft;
  }
  isJoined(e) {
    return e.joinWith !== JoinWith.None;
  }
  split(e, currPt) {
    let op;
    if (e.joinWith === JoinWith.Right) {
      e.joinWith = JoinWith.None;
      e.nextInAEL.joinWith = JoinWith.None;
      op = this.addLocalMinPoly(e, e.nextInAEL, currPt, true);
      this.noteRoundedPt(e, e.nextInAEL, currPt);
    } else {
      e.joinWith = JoinWith.None;
      e.prevInAEL.joinWith = JoinWith.None;
      op = this.addLocalMinPoly(e.prevInAEL, e, currPt, true);
      this.noteRoundedPt(e.prevInAEL, e, currPt);
    }
    if (this.collectCrossingOps)
      this.crossingOps.push(op);
  }
  setSides(outrec, startEdge, endEdge) {
    outrec.frontEdge = startEdge;
    outrec.backEdge = endEdge;
  }
  findEdgeWithMatchingLocMin(e) {
    let result = e.nextInAEL;
    while (result !== null) {
      if (result.localMin?.equals(e.localMin))
        return result;
      if (!_ClipperBase.isHorizontal(result) && !(e.bot.x === result.bot.x && e.bot.y === result.bot.y))
        result = null;
      else
        result = result.nextInAEL;
    }
    result = e.prevInAEL;
    while (result !== null) {
      if (result.localMin?.equals(e.localMin))
        return result;
      if (!_ClipperBase.isHorizontal(result) && !(e.bot.x === result.bot.x && e.bot.y === result.bot.y))
        return null;
      result = result.prevInAEL;
    }
    return result;
  }
  addOutPt(ae, pt) {
    const outrec = ae.outrec;
    const toFront = _ClipperBase.isFront(ae);
    const opFront = outrec.pts;
    const opBack = opFront.next;
    if (toFront && pt.x === opFront.pt.x && pt.y === opFront.pt.y) {
      return opFront;
    } else if (!toFront && pt.x === opBack.pt.x && pt.y === opBack.pt.y) {
      return opBack;
    }
    const newOp = new OutPt(pt, outrec);
    opBack.prev = newOp;
    newOp.prev = opFront;
    newOp.next = opBack;
    opFront.next = newOp;
    if (toFront)
      outrec.pts = newOp;
    return newOp;
  }
  addLocalMaxPoly(ae1, ae2, pt) {
    if (this.isJoined(ae1))
      this.split(ae1, pt);
    if (this.isJoined(ae2))
      this.split(ae2, pt);
    if (_ClipperBase.isFront(ae1) === _ClipperBase.isFront(ae2)) {
      if (_ClipperBase.isOpenEnd(ae1)) {
        this.swapFrontBackSides(ae1.outrec);
      } else if (_ClipperBase.isOpenEnd(ae2)) {
        this.swapFrontBackSides(ae2.outrec);
      } else {
        this.succeeded = false;
        return null;
      }
    }
    const result = this.addOutPt(ae1, pt);
    if (ae1.outrec === ae2.outrec) {
      const outrec = ae1.outrec;
      outrec.pts = result;
      if (this.usingPolytree) {
        const e = _ClipperBase.getPrevHotEdge(ae1);
        outrec.isSweepRing = true;
        outrec.isSweepOuter = _ClipperBase.isFront(ae1);
        if (e === null) {
          outrec.owner = null;
        } else {
          this.setOwner(outrec, e.outrec);
        }
      }
      this.uncoupleOutRec(ae1);
    } else if (_ClipperBase.isOpen(ae1)) {
      if (ae1.windDx < 0) {
        this.joinOutrecPaths(ae1, ae2);
      } else {
        this.joinOutrecPaths(ae2, ae1);
      }
    } else if (ae1.outrec.idx < ae2.outrec.idx) {
      this.joinOutrecPaths(ae1, ae2);
    } else {
      this.joinOutrecPaths(ae2, ae1);
    }
    return result;
  }
  swapFrontBackSides(outrec) {
    const ae2 = outrec.frontEdge;
    outrec.frontEdge = outrec.backEdge;
    outrec.backEdge = ae2;
    outrec.pts = outrec.pts.next;
  }
  setOwner(outrec, newOwner, outrecIsNew = false) {
    while (newOwner.owner !== null && newOwner.owner.pts === null) {
      newOwner.owner = newOwner.owner.owner;
      newOwner.isSweepRing = false;
    }
    let tmp = newOwner;
    if (!outrecIsNew) {
      while (tmp !== null && tmp !== outrec) {
        tmp = tmp.owner;
      }
    }
    if (tmp === outrec) {
      newOwner.owner = outrec.owner;
      newOwner.isSweepRing = false;
    }
    outrec.owner = newOwner;
  }
  uncoupleOutRec(ae) {
    const outrec = ae.outrec;
    if (outrec === null)
      return;
    outrec.frontEdge.outrec = null;
    outrec.backEdge.outrec = null;
    outrec.frontEdge = null;
    outrec.backEdge = null;
  }
  joinOutrecPaths(ae1, ae2) {
    const p1Start = ae1.outrec.pts;
    const p2Start = ae2.outrec.pts;
    const p1End = p1Start.next;
    const p2End = p2Start.next;
    if (_ClipperBase.isFront(ae1)) {
      p2End.prev = p1Start;
      p1Start.next = p2End;
      p2Start.next = p1End;
      p1End.prev = p2Start;
      ae1.outrec.pts = p2Start;
      ae1.outrec.frontEdge = ae2.outrec.frontEdge;
      if (ae1.outrec.frontEdge !== null) {
        ae1.outrec.frontEdge.outrec = ae1.outrec;
      }
    } else {
      p1End.prev = p2Start;
      p2Start.next = p1End;
      p1Start.next = p2End;
      p2End.prev = p1Start;
      ae1.outrec.backEdge = ae2.outrec.backEdge;
      if (ae1.outrec.backEdge !== null) {
        ae1.outrec.backEdge.outrec = ae1.outrec;
      }
    }
    if (ae2.outrec.hasRoundedPt)
      ae1.outrec.hasRoundedPt = true;
    ae2.outrec.frontEdge = null;
    ae2.outrec.backEdge = null;
    ae2.outrec.pts = null;
    this.setOwner(ae2.outrec, ae1.outrec);
    ae2.outrec.isJoined = !ae2.outrec.isOpen;
    if (_ClipperBase.isOpenEnd(ae1)) {
      ae2.outrec.pts = ae1.outrec.pts;
      ae1.outrec.pts = null;
    }
    ae1.outrec = null;
    ae2.outrec = null;
  }
  swapOutrecs(ae1, ae2) {
    const or1 = ae1.outrec;
    const or2 = ae2.outrec;
    if (or1 === or2) {
      const ae = or1.frontEdge;
      or1.frontEdge = or1.backEdge;
      or1.backEdge = ae;
      return;
    }
    if (or1 !== null) {
      if (ae1 === or1.frontEdge) {
        or1.frontEdge = ae2;
      } else {
        or1.backEdge = ae2;
      }
    }
    if (or2 !== null) {
      if (ae2 === or2.frontEdge) {
        or2.frontEdge = ae1;
      } else {
        or2.backEdge = ae1;
      }
    }
    ae1.outrec = or2;
    ae2.outrec = or1;
  }
  disposeIntersectNodes() {
    this.intersectList.length = 0;
  }
  static ptsReallyClose(pt1, pt2) {
    return Math.abs(pt1.x - pt2.x) < 2 && Math.abs(pt1.y - pt2.y) < 2;
  }
  static isVerySmallTriangle(op) {
    return op.next.next === op.prev && (_ClipperBase.ptsReallyClose(op.prev.pt, op.next.pt) || _ClipperBase.ptsReallyClose(op.pt, op.next.pt) || _ClipperBase.ptsReallyClose(op.pt, op.prev.pt));
  }
  // TS: cleanCollinear has already dropped the very small triangles that are leftovers of rounding
  static buildPath(op, reverse, isOpen, path) {
    if (op === null || op.next === op || !isOpen && op.next === op.prev)
      return false;
    path.length = 0;
    let lastPt;
    let op2;
    if (reverse) {
      lastPt = op.pt;
      op2 = op.prev;
    } else {
      op = op.next;
      lastPt = op.pt;
      op2 = op.next;
    }
    path.push(lastPt);
    while (op2 !== op) {
      if (!(op2.pt.x === lastPt.x && op2.pt.y === lastPt.y)) {
        lastPt = op2.pt;
        path.push(lastPt);
      }
      if (reverse) {
        op2 = op2.prev;
      } else {
        op2 = op2.next;
      }
    }
    return true;
  }
  buildPaths(solutionClosed, solutionOpen) {
    solutionClosed.length = 0;
    solutionOpen.length = 0;
    let i = 0;
    while (i < this.outrecList.length) {
      const outrec = this.outrecList[i++];
      if (outrec.pts === null)
        continue;
      const path = [];
      if (outrec.isOpen) {
        if (_ClipperBase.buildPath(outrec.pts, this.reverseSolution, true, path)) {
          solutionOpen.push(path);
        }
      } else {
        this.cleanCollinear(outrec);
        if (_ClipperBase.buildPath(outrec.pts, this.reverseSolution, false, path)) {
          solutionClosed.push(path);
        }
      }
    }
    return true;
  }
  buildTree(polytree, solutionOpen) {
    polytree.clear();
    solutionOpen.length = 0;
    let i = 0;
    while (i < this.outrecList.length) {
      const outrec = this.outrecList[i++];
      if (outrec.pts === null)
        continue;
      if (outrec.isOpen) {
        const openPath = [];
        if (_ClipperBase.buildPath(outrec.pts, this.reverseSolution, true, openPath)) {
          solutionOpen.push(openPath);
        }
        continue;
      }
      if (this.checkBounds(outrec)) {
        this.recursiveCheckOwners(outrec, polytree);
      }
    }
  }
  checkBounds(outrec) {
    if (outrec.pts === null)
      return false;
    if (!Rect64Utils.isEmpty(outrec.bounds))
      return true;
    this.cleanCollinear(outrec);
    if (outrec.pts === null || !_ClipperBase.buildPath(outrec.pts, this.reverseSolution, false, outrec.path)) {
      return false;
    }
    outrec.bounds = InternalClipper.getBounds(outrec.path);
    return true;
  }
  recursiveCheckOwners(outrec, polypath) {
    if (outrec.polypath !== null || Rect64Utils.isEmpty(outrec.bounds))
      return;
    this.climbOwners(outrec);
    const sweepOwner = this.climbSweepOwner;
    const chainEnd = this.climbChainEnd;
    const sweepChain = this.climbSweepChain;
    if (outrec.owner !== null && outrec.owner.polypath === null)
      this.placeOwners(outrec.owner, polypath);
    this.placeOutRec(outrec, sweepOwner, chainEnd, sweepChain, polypath);
  }
  placeOwners(start, polypath) {
    const owners = [];
    const sweepOwners = [];
    const chainEnds = [];
    const sweepChains = [];
    for (let owner = start; owner !== null && owner.polypath === null && !Rect64Utils.isEmpty(owner.bounds); owner = owner.owner) {
      this.climbOwners(owner);
      owners.push(owner);
      sweepOwners.push(this.climbSweepOwner);
      chainEnds.push(this.climbChainEnd);
      sweepChains.push(this.climbSweepChain);
    }
    for (let i = owners.length - 1; i >= 0; i--) {
      this.placeOutRec(owners[i], sweepOwners[i], chainEnds[i], sweepChains[i], polypath);
    }
  }
  // TS: the climb's results are left in these fields, where C++ returns a struct
  climbSweepOwner = null;
  climbChainEnd = null;
  climbSweepChain = false;
  // a ring's owner search, whose results wait until its owner is in the tree
  climbOwners(outrec) {
    let sweepOwner = outrec.isSweepRing ? outrec.owner : null;
    while (sweepOwner !== null && sweepOwner.isJoined)
      sweepOwner = sweepOwner.owner;
    let sweepChain = outrec.isSweepRing;
    let chainEnd = null;
    let skipDisposed = true;
    while (outrec.owner !== null) {
      if (outrec.owner.splits !== null && this.checkSplitOwner(outrec, outrec.owner.splits, skipDisposed ? this.getRealOutRec(outrec.owner.owner) : null))
        break;
      if (outrec.owner.pts !== null && this.checkBounds(outrec.owner) && // Fast reject: a container must contain the child's bounds.
      this.containsRect(outrec.owner.bounds, outrec.bounds)) {
        if (this.path1InsideOwner(outrec.pts, outrec.owner)) {
          chainEnd = outrec.owner;
          break;
        }
        skipDisposed = false;
      }
      sweepChain = sweepChain && _ClipperBase.isSweepSibling(outrec.owner, outrec);
      outrec.owner = outrec.owner.owner;
    }
    this.climbSweepOwner = sweepOwner;
    this.climbChainEnd = chainEnd;
    this.climbSweepChain = sweepChain;
  }
  placeOutRec(outrec, sweepOwner, chainEnd, sweepChain, polypath) {
    outrec.nestsAsSweep = sweepChain && (outrec.owner === null || outrec.owner === chainEnd && chainEnd.isSweepRing && chainEnd.isSweepOuter !== outrec.isSweepOuter && chainEnd.nestsAsSweep);
    if (sweepChain && chainEnd !== null && chainEnd.isSweepRing && chainEnd.isSweepOuter === outrec.isSweepOuter)
      sweepOwner = chainEnd;
    if (sweepOwner !== null)
      this.checkSweepOwner(outrec, sweepOwner, polypath);
    if (outrec.owner !== null) {
      outrec.polypath = outrec.owner.polypath.addChild(outrec.path);
    } else {
      outrec.polypath = polypath.addChild(outrec.path);
    }
  }
  // An unplaced sibling keeps its sweep owner, and one placed as the sweep has it holds the parent the sweep gives it,
  // so a sibling of the ring's sweep type adds no nesting level, and nor does a ring joined into its owner
  static isSweepSibling(owner, outrec) {
    return owner.isSweepRing && owner.isSweepOuter === outrec.isSweepOuter && (owner.polypath === null || owner.nestsAsSweep) || owner.isJoined;
  }
  // A vertex near the boundary can change sides after rounding
  hasVertexClearlyOn(op1, op2, side) {
    const k = 2;
    const p = { x: 0, y: 0 };
    let op = op1;
    do {
      const x = op.pt.x;
      const y = op.pt.y;
      if (this.pointInOpPolygon(op.pt, op2) === side) {
        let clear = true;
        for (let i = 0; i < 4 && clear; i++) {
          p.x = (i & 1) === 0 ? x - k : x + k;
          p.y = i < 2 ? y - k : y + k;
          clear = this.pointInOpPolygon(p, op2) === side;
        }
        if (clear)
          return true;
      }
      op = op.next;
    } while (op !== op1);
    return false;
  }
  // Beyond 2^44 the sweep's rounding has nested rings where they don't lie. Only edges in the ring's band can share a
  // scanline with it, so input elsewhere can't change where the sweep closes it
  isInputSmall(outrec) {
    const limit = 17592186044416;
    const bands = this.sweepBands;
    if (bands.length === 0) {
      const all = [];
      for (const lm of this.minimaList) {
        let v = lm.vertex;
        let top = v.pt.y;
        let bottom = v.pt.y;
        let small = true;
        do {
          if (v.pt.y < top)
            top = v.pt.y;
          if (v.pt.y > bottom)
            bottom = v.pt.y;
          small = small && Math.abs(v.pt.x) <= limit && Math.abs(v.pt.y) <= limit;
          v = v.next;
        } while ((v.flags & VertexFlags.LocalMin) === VertexFlags.None);
        if (v.pt.y > bottom)
          bottom = v.pt.y;
        all.push([top, bottom, small ? 1 : 0]);
      }
      all.sort((a, b) => a[0] - b[0]);
      for (const band of all) {
        const n = bands.length;
        if (n > 0 && band[0] <= bands[n - 2]) {
          if (band[1] > bands[n - 2])
            bands[n - 2] = band[1];
          if (band[2] === 0)
            bands[n - 1] = 0;
        } else {
          bands.push(band[0], band[1], band[2]);
        }
      }
    }
    let lo = 0;
    let hi = bands.length / 3;
    while (lo < hi) {
      const mid = lo + hi >>> 1;
      if (outrec.bounds.top < bands[mid * 3])
        hi = mid;
      else
        lo = mid + 1;
    }
    return lo > 0 && bands[(lo - 1) * 3 + 2] === 1;
  }
  // At a ring's close the region right of the previous hot edge is the ring's exterior, which settles containment
  // exactly where vertex tests can't, as when the rings overlap by under a unit
  checkSweepOwner(outrec, sweepOwner, polypath) {
    if (!sweepOwner.isSweepRing)
      return;
    const atRoot = sweepOwner.polypath === null && sweepOwner.owner === null && this.checkBounds(sweepOwner);
    if (!atRoot && (sweepOwner.polypath === null || !sweepOwner.nestsAsSweep))
      return;
    const inside2 = sweepOwner.isSweepOuter !== outrec.isSweepOuter;
    const expected = inside2 ? sweepOwner : sweepOwner.owner;
    if (outrec.owner !== expected) {
      if (!inside2 && outrec.owner !== sweepOwner || !this.isInputSmall(outrec) || this.hasVertexClearlyOn(outrec.pts, sweepOwner.pts, inside2 ? PointInPolygonResult.IsOutside : PointInPolygonResult.IsInside))
        return;
      outrec.owner = expected;
      if (expected !== null && expected.polypath === null) {
        this.recursiveCheckOwners(expected, polypath);
      }
    }
    outrec.nestsAsSweep = true;
  }
  cleanCollinear(outrec) {
    outrec = this.getRealOutRec(outrec);
    if (outrec === null || outrec.isOpen || outrec.isCleaned)
      return;
    outrec.isCleaned = true;
    if (!_ClipperBase.isValidClosedPath(outrec.pts)) {
      outrec.pts = null;
      outrec.isDisposed = true;
      return;
    }
    if (!this.removeCollinear(outrec))
      return;
    while (this.fixSelfIntersects(outrec)) {
      if (outrec.pts === null)
        return;
      const wasTriangle = outrec.pts.prev === outrec.pts.next.next;
      if (!this.removeCollinear(outrec))
        return;
      if (!wasTriangle && outrec.pts.prev === outrec.pts.next.next)
        return;
    }
    const op = outrec.pts;
    if (op !== null && outrec.hasRoundedPt && _ClipperBase.isVerySmallTriangle(op) && !this.isRegionOfInput(op, outrec)) {
      outrec.pts = null;
      outrec.isDisposed = true;
    }
  }
  // removes the ring's collinear points, and returns false when that leaves no ring
  removeCollinear(outrec) {
    let startOp = outrec.pts;
    let op2 = startOp;
    while (true) {
      if (op2 !== null && InternalClipper.isCollinear(op2.prev.pt, op2.pt, op2.next.pt) && (op2.pt.x === op2.prev.pt.x && op2.pt.y === op2.prev.pt.y || op2.pt.x === op2.next.pt.x && op2.pt.y === op2.next.pt.y || !this.preserveCollinear || InternalClipper.dotProductSign(op2.prev.pt, op2.pt, op2.next.pt) < 0)) {
        if (op2 === outrec.pts) {
          outrec.pts = op2.prev;
        }
        op2 = this.disposeOutPt(op2);
        if (!_ClipperBase.isValidClosedPath(op2)) {
          outrec.pts = null;
          outrec.isDisposed = true;
          return false;
        }
        startOp = op2;
        continue;
      }
      if (op2 === null)
        break;
      op2 = op2.next;
      if (op2 === startOp)
        break;
    }
    return true;
  }
  static isValidClosedPath(op) {
    return op !== null && op.next !== op && op.next !== op.prev;
  }
  // TS: whether a very small triangle is a region of the input. It must have room for a point 0.7 from each side,
  // about as far as rounding moves a point. Then it is one when a side is an input edge, and otherwise the windings
  // at its centroid decide. A triangle met while resolveRegions cleans the rings is kept for it to decide
  isRegionOfInput(op, outrec) {
    const a = op.pt, b = op.next.pt, c = op.prev.pt;
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    if (Math.abs(bx * cy - by * cx) < 0.7 * (Math.hypot(bx, by) + Math.hypot(cx, cy) + Math.hypot(cx - bx, cy - by)))
      return false;
    if (this.hasInputSide(a, b, c))
      return true;
    if (this.pendingRegions !== null) {
      this.pendingRegions.push(outrec);
      return true;
    }
    return this.resolveRegions(outrec);
  }
  // TS: decides the very small triangles that no input edge decides, and returns the answer for the first. A triangle
  // is a region when at its centroid the input is filled as the triangle claims and the other rings leave that for
  // it to say: none around an outer triangle, one outer ring around a hole. The other rings are cleaned first so
  // that they are as they will be returned, which finds the rest of these triangles. Then one pass over the input
  // and one over the rings serve them all, each edge going only to the centroids at its height
  resolveRegions(first) {
    const pending = [first];
    this.pendingRegions = pending;
    for (let i = 0; i < this.outrecList.length; i++) {
      const ring = this.outrecList[i];
      if (ring.pts !== null && !ring.isOpen)
        this.cleanCollinear(ring);
    }
    this.pendingRegions = null;
    const regions = [];
    for (const ring of pending)
      regions.push(new RegionQuery(ring));
    const grid = new RegionGrid(regions);
    const bounds = { left: 0, top: 0, right: 0, bottom: 0 };
    const scratch = [];
    const walked = /* @__PURE__ */ new Set();
    for (const lm of this.minimaList) {
      const start = lm.vertex;
      if (lm.isOpen || walked.has(start))
        continue;
      bounds.left = bounds.right = start.pt.x;
      bounds.top = bounds.bottom = start.pt.y;
      let v = start;
      do {
        if ((v.flags & VertexFlags.LocalMin) !== VertexFlags.None)
          walked.add(v);
        _ClipperBase.growBounds(bounds, v.pt);
        v = v.next;
      } while (v !== start);
      const near = grid.within(bounds, scratch);
      if (near.length === 0)
        continue;
      const pathType = lm.polytype === PathType.Subject ? 0 : 1;
      do {
        _ClipperBase.windAround(near, v.pt, v.next.pt, pathType, null);
        v = v.next;
      } while (v !== start);
    }
    const isPending = new Set(pending);
    for (const ring of this.outrecList) {
      const start = ring.pts;
      if (start === null || ring.isOpen || isPending.has(ring))
        continue;
      bounds.left = bounds.right = start.pt.x;
      bounds.top = bounds.bottom = start.pt.y;
      let op = start;
      do {
        _ClipperBase.growBounds(bounds, op.pt);
        op = op.next;
      } while (op !== start);
      const near = grid.within(bounds, scratch);
      if (near.length === 0)
        continue;
      do {
        _ClipperBase.windAround(near, op.pt, op.next.pt, 2, null);
        op = op.next;
      } while (op !== start);
    }
    let result = false;
    for (const region of regions) {
      const ring = region.ring;
      if (this.isRegionAtCentroid(region)) {
        if (ring === first)
          result = true;
        const a = ring.pts.pt, b = ring.pts.next.pt, c = ring.pts.prev.pt;
        bounds.left = bounds.right = a.x;
        bounds.top = bounds.bottom = a.y;
        _ClipperBase.growBounds(bounds, b);
        _ClipperBase.growBounds(bounds, c);
        const near = grid.within(bounds, scratch);
        _ClipperBase.windAround(near, a, b, 2, ring);
        _ClipperBase.windAround(near, b, c, 2, ring);
        _ClipperBase.windAround(near, c, a, 2, ring);
      } else {
        ring.pts = null;
        ring.isDisposed = true;
      }
    }
    return result;
  }
  isRegionAtCentroid(region) {
    if (Number.isNaN(region.subj) || Number.isNaN(region.clip))
      return false;
    if (region.others !== (region.isOuter ? 0 : 1))
      return false;
    const inSubj = this.isFilledWinding(region.subj), inClip = this.isFilledWinding(region.clip);
    switch (this.cliptype) {
      case ClipType.Intersection:
        return (inSubj && inClip) === region.isOuter;
      case ClipType.Union:
        return (inSubj || inClip) === region.isOuter;
      case ClipType.Difference:
        return (inSubj && !inClip) === region.isOuter;
      case ClipType.Xor:
        return inSubj !== inClip === region.isOuter;
      default:
        return false;
    }
  }
  static growBounds(bounds, pt) {
    if (pt.x < bounds.left)
      bounds.left = pt.x;
    else if (pt.x > bounds.right)
      bounds.right = pt.x;
    if (pt.y < bounds.top)
      bounds.top = pt.y;
    else if (pt.y > bounds.bottom)
      bounds.bottom = pt.y;
  }
  // TS: adds the winding of the edge from p to n around each centroid at a height the edge reaches, to the subject
  // (0), clip (1) or ring (2) count. The regions are sorted by height
  static windAround(regions, p, n, count, self) {
    const yMin = p.y < n.y ? p.y : n.y, yMax = p.y < n.y ? n.y : p.y;
    let i = 0;
    let end = regions.length;
    while (i < end) {
      const mid = i + end >>> 1;
      if (regions[mid].height < yMin)
        i = mid + 1;
      else
        end = mid;
    }
    for (; i < regions.length && regions[i].height <= yMax; i++) {
      const region = regions[i];
      if (region.ring === self)
        continue;
      const py = 3 * (p.y - region.ay), ny = 3 * (n.y - region.ay), qy = region.qy;
      const px = 3 * (p.x - region.ax), nx = 3 * (n.x - region.ax), qx = region.qx;
      let wind;
      const crosses = py <= qy !== ny <= qy;
      if (crosses && px < qx && nx < qx)
        continue;
      if (crosses && px > qx && nx > qx && px <= Number.MAX_SAFE_INTEGER && nx <= Number.MAX_SAFE_INTEGER) {
        wind = ny > py ? 1 : -1;
      } else {
        wind = _ClipperBase.edgeWinding(px, py, nx, ny, qx, qy);
        if (wind === 0)
          continue;
      }
      if (count === 0)
        region.subj += wind;
      else if (count === 1)
        region.clip += wind;
      else
        region.others += wind;
    }
  }
  // TS: whether some closed input path has an edge between two of these three points. The first few triangles of a
  // run read through the input, which costs less than indexing it when there are no more of them
  hasInputSide(a, b, c) {
    if (this.inputTable === null) {
      if (this.inputSideScans++ >= 4) {
        this.indexInputVertices();
      } else {
        for (const lm of this.minimaList) {
          if (lm.isOpen)
            continue;
          let v = lm.vertex;
          do {
            const pt = v.pt, next = v.next.pt;
            if (_ClipperBase.isOneOf(pt, a, b, c) && _ClipperBase.isOneOf(next, a, b, c) && (pt.x !== next.x || pt.y !== next.y))
              return true;
            v = v.next;
          } while ((v.flags & VertexFlags.LocalMin) === VertexFlags.None);
        }
        return false;
      }
    }
    return this.isInputEdge(a, b) || this.isInputEdge(b, c) || this.isInputEdge(c, a);
  }
  static isOneOf(pt, a, b, c) {
    return pt.x === a.x && pt.y === a.y || pt.x === b.x && pt.y === b.y || pt.x === c.x && pt.y === c.y;
  }
  static hashPoint(pt) {
    return Math.imul(pt.x | 0, 73856093) ^ Math.imul(pt.y | 0, 19349663) ^ Math.imul(pt.x / 4294967296 | 0, 83492791) ^ Math.imul(pt.y / 4294967296 | 0, 2654435761);
  }
  // TS: the vertices of the closed input paths in a hash table by point, at least half empty
  indexInputVertices() {
    const vertices = this.inputVertices;
    vertices.length = 0;
    for (const lm of this.minimaList) {
      if (lm.isOpen)
        continue;
      let v = lm.vertex;
      do {
        vertices.push(v);
        v = v.next;
      } while ((v.flags & VertexFlags.LocalMin) === VertexFlags.None);
    }
    let size = 16;
    while (size < 2 * vertices.length)
      size *= 2;
    const table = new Int32Array(size).fill(-1);
    const mask = size - 1;
    for (let i = 0; i < vertices.length; i++) {
      let slot = _ClipperBase.hashPoint(vertices[i].pt) & mask;
      while (table[slot] !== -1)
        slot = slot + 1 & mask;
      table[slot] = i;
    }
    this.inputTable = table;
  }
  // TS: whether some closed input path has an edge between these two points
  isInputEdge(pt1, pt2) {
    const vertices = this.inputVertices;
    const table = this.inputTable;
    const mask = table.length - 1;
    for (let slot = _ClipperBase.hashPoint(pt1) & mask; table[slot] !== -1; slot = slot + 1 & mask) {
      const v = vertices[table[slot]];
      if (v.pt.x !== pt1.x || v.pt.y !== pt1.y)
        continue;
      const prev = v.prev.pt, next = v.next.pt;
      if (prev.x === pt2.x && prev.y === pt2.y || next.x === pt2.x && next.y === pt2.y)
        return true;
    }
    return false;
  }
  isFilledWinding(wind) {
    switch (this.fillrule) {
      case FillRule.EvenOdd:
        return (wind & 1) !== 0;
      case FillRule.NonZero:
        return wind !== 0;
      case FillRule.Positive:
        return wind > 0;
      default:
        return wind < 0;
    }
  }
  // TS: the winding the edge from p to n adds around q, or NaN when q is on the edge or the coordinates are too
  // large to tell
  static edgeWinding(px, py, nx, ny, qx, qy) {
    if (py <= qy === ny <= qy) {
      if (py === qy && ny === qy)
        return px < qx === nx < qx && px !== qx && nx !== qx ? 0 : NaN;
      return py === qy && px === qx || ny === qy && nx === qx ? NaN : 0;
    }
    const dx1 = nx - px, dy1 = ny - py, dx2 = qx - nx, dy2 = qy - ny;
    let side;
    if (dx1 < 67108864 && dx1 > -67108864 && dy1 < 67108864 && dy1 > -67108864 && dx2 < 67108864 && dx2 > -67108864 && dy2 < 67108864 && dy2 > -67108864) {
      const cross = dx1 * dy2 - dy1 * dx2;
      side = cross > 0 ? 1 : cross < 0 ? -1 : 0;
    } else {
      if (!Number.isSafeInteger(px) || !Number.isSafeInteger(py) || !Number.isSafeInteger(nx) || !Number.isSafeInteger(ny))
        return NaN;
      side = InternalClipper.crossProductSign({ x: px, y: py }, { x: nx, y: ny }, { x: qx, y: qy });
    }
    if (side === 0)
      return NaN;
    return ny > py === side > 0 ? side : 0;
  }
  disposeOutPt(op) {
    const result = op.next === op ? null : op.next;
    op.prev.next = op.next;
    op.next.prev = op.prev;
    return result;
  }
  // TS: returns whether it split the ring
  fixSelfIntersects(outrec) {
    let op2 = outrec.pts;
    if (op2.prev === op2.next.next) {
      return false;
    }
    let split = false;
    while (true) {
      if (op2.next && op2.next.next && this.boundingBoxesOverlap(op2.prev.pt, op2.pt, op2.next.pt, op2.next.next.pt) && InternalClipper.segsIntersect(op2.prev.pt, op2.pt, op2.next.pt, op2.next.next.pt)) {
        if (op2 === outrec.pts || op2.next === outrec.pts) {
          outrec.pts = outrec.pts.prev;
        }
        this.doSplitOp(outrec, op2);
        split = true;
        if (outrec.pts === null)
          return true;
        op2 = outrec.pts;
        if (op2.prev === op2.next.next)
          break;
        continue;
      }
      op2 = op2.next;
      if (op2 === outrec.pts)
        break;
    }
    return split;
  }
  doSplitOp(outrec, splitOp) {
    const prevOp = splitOp.prev;
    const nextNextOp = splitOp.next.next;
    outrec.pts = prevOp;
    const ip = InternalClipper.getLineIntersectPt(prevOp.pt, splitOp.pt, splitOp.next.pt, nextNextOp.pt);
    if (this.zCallbackInternal) {
      this.zCallbackInternal(prevOp.pt, splitOp.pt, splitOp.next.pt, nextNextOp.pt, ip);
    }
    const doubleArea1 = _ClipperBase.areaOutPt(prevOp);
    const absDoubleArea1 = doubleArea1 < B02 ? -doubleArea1 : doubleArea1;
    if (absDoubleArea1 < B42) {
      outrec.pts = null;
      outrec.isDisposed = true;
      return;
    }
    const doubleArea2 = this.areaTriangle(ip, splitOp.pt, splitOp.next.pt);
    const absDoubleArea2 = doubleArea2 < B02 ? -doubleArea2 : doubleArea2;
    outrec.isSweepRing = false;
    outrec.hasRoundedPt = true;
    if (ip.x === prevOp.pt.x && ip.y === prevOp.pt.y || ip.x === nextNextOp.pt.x && ip.y === nextNextOp.pt.y) {
      nextNextOp.prev = prevOp;
      prevOp.next = nextNextOp;
    } else {
      const newOp2 = new OutPt(ip, outrec);
      newOp2.prev = prevOp;
      newOp2.next = nextNextOp;
      nextNextOp.prev = newOp2;
      prevOp.next = newOp2;
    }
    if (absDoubleArea2 < B1)
      return;
    const isHoleOfRemainder = !(absDoubleArea2 > absDoubleArea1) && doubleArea2 > B02 !== doubleArea1 > B02;
    if (isHoleOfRemainder && !_ClipperBase.triangleInsidePath(prevOp, ip, splitOp.pt, splitOp.next.pt))
      return;
    const newOutRec = this.newOutRec();
    newOutRec.hasRoundedPt = true;
    newOutRec.owner = isHoleOfRemainder ? outrec : outrec.owner;
    splitOp.outrec = newOutRec;
    splitOp.next.outrec = newOutRec;
    const newOp = new OutPt(ip, newOutRec);
    newOp.prev = splitOp.next;
    newOp.next = splitOp;
    newOutRec.pts = newOp;
    splitOp.prev = newOp;
    splitOp.next.next = newOp;
    if (!this.usingPolytree)
      return;
    if (this.path1InsidePath2(prevOp, newOp)) {
      if (newOutRec.splits === null)
        newOutRec.splits = [];
      newOutRec.splits.push(outrec.idx);
    } else {
      if (outrec.splits === null)
        outrec.splits = [];
      outrec.splits.push(newOutRec.idx);
    }
  }
  // returns true when the triangle's centroid has a non-zero winding number
  // relative to the closed path at op (the centroid is kept in doubles so that
  // it isn't rounded outside a very thin triangle)
  static triangleInsidePath(op, a, b, c) {
    const x = (a.x + b.x + c.x) / 3;
    const y = (a.y + b.y + c.y) / 3;
    let winding = 0;
    let op2 = op;
    do {
      const p = op2.pt;
      const q = op2.next.pt;
      const cross = (q.x - p.x) * (y - p.y) - (x - p.x) * (q.y - p.y);
      if (p.y <= y) {
        if (q.y > y && cross > 0)
          winding++;
      } else if (q.y <= y && cross < 0) {
        winding--;
      }
      op2 = op2.next;
    } while (op2 !== op);
    return winding !== 0;
  }
  static areaOutPt(op) {
    const maxCoord = InternalClipper.maxCoordForSafeAreaProduct;
    let area2 = 0;
    let allSmall = true;
    let op2 = op;
    do {
      const prev = op2.prev;
      const pt = op2.pt;
      if (Math.abs(prev.pt.x) >= maxCoord || Math.abs(prev.pt.y) >= maxCoord || Math.abs(pt.x) >= maxCoord || Math.abs(pt.y) >= maxCoord) {
        allSmall = false;
        break;
      }
      area2 += (prev.pt.y + pt.y) * (prev.pt.x - pt.x);
      op2 = op2.next;
    } while (op2 !== op);
    if (allSmall) {
      return BigInt(Math.round(area2));
    }
    let areaBig = B02;
    op2 = op;
    do {
      const prev = op2.prev;
      if (Number.isSafeInteger(prev.pt.y) && Number.isSafeInteger(op2.pt.y) && Number.isSafeInteger(prev.pt.x) && Number.isSafeInteger(op2.pt.x)) {
        const sumBig = BigInt(prev.pt.y) + BigInt(op2.pt.y);
        const diffBig = BigInt(prev.pt.x) - BigInt(op2.pt.x);
        areaBig += sumBig * diffBig;
      } else {
        const sum = prev.pt.y + op2.pt.y;
        const diff = prev.pt.x - op2.pt.x;
        areaBig += BigInt(Math.round(sum * diff));
      }
      op2 = op2.next;
    } while (op2 !== op);
    return areaBig;
  }
  areaTriangle(pt1, pt2, pt3) {
    const maxCoord = InternalClipper.maxCoordForSafeAreaProduct;
    if (Math.abs(pt1.x) < maxCoord && Math.abs(pt1.y) < maxCoord && Math.abs(pt2.x) < maxCoord && Math.abs(pt2.y) < maxCoord && Math.abs(pt3.x) < maxCoord && Math.abs(pt3.y) < maxCoord) {
      const area3 = (pt3.y + pt1.y) * (pt3.x - pt1.x) + (pt1.y + pt2.y) * (pt1.x - pt2.x) + (pt2.y + pt3.y) * (pt2.x - pt3.x);
      return BigInt(Math.round(area3));
    }
    if (Number.isSafeInteger(pt1.x) && Number.isSafeInteger(pt1.y) && Number.isSafeInteger(pt2.x) && Number.isSafeInteger(pt2.y) && Number.isSafeInteger(pt3.x) && Number.isSafeInteger(pt3.y)) {
      const term1 = (BigInt(pt3.y) + BigInt(pt1.y)) * (BigInt(pt3.x) - BigInt(pt1.x));
      const term2 = (BigInt(pt1.y) + BigInt(pt2.y)) * (BigInt(pt1.x) - BigInt(pt2.x));
      const term3 = (BigInt(pt2.y) + BigInt(pt3.y)) * (BigInt(pt2.x) - BigInt(pt3.x));
      return term1 + term2 + term3;
    }
    const area2 = (pt3.y + pt1.y) * (pt3.x - pt1.x) + (pt1.y + pt2.y) * (pt1.x - pt2.x) + (pt2.y + pt3.y) * (pt2.x - pt3.x);
    return BigInt(Math.round(area2));
  }
  isValidOwner(outRec, testOwner) {
    while (testOwner !== null && testOwner !== outRec) {
      testOwner = testOwner.owner;
    }
    return testOwner === null;
  }
  containsRect(rect, rec) {
    return rec.left >= rect.left && rec.right <= rect.right && rec.top >= rect.top && rec.bottom <= rect.bottom;
  }
  checkSplitOwner(outrec, splits, skipOwner) {
    let waiting = null;
    let idx = 0;
    let split = outrec;
    let step = 0;
    for (; ; ) {
      if (step === 0) {
        if (idx >= splits.length) {
          if (waiting === null)
            return false;
          splits = waiting.splits;
          idx = waiting.idx;
          split = waiting.split;
          step = waiting.step;
          waiting = waiting.prev;
          continue;
        }
        split = this.outrecList[splits[idx]];
        step = 1;
        if (split.pts === null && split.splits !== null) {
          if (split.recursiveSplit === outrec) {
            ++idx;
            step = 0;
            continue;
          }
          split.recursiveSplit = outrec;
          waiting = { splits, idx, split, step, prev: waiting };
          splits = split.splits;
          idx = 0;
          step = 0;
          continue;
        }
      }
      if (step === 1) {
        const disposed = split.isDisposed;
        const real = this.getRealOutRec(split);
        if (real === null || real === outrec || disposed && real === skipOwner || real.recursiveSplit === outrec) {
          ++idx;
          step = 0;
          continue;
        }
        real.recursiveSplit = outrec;
        split = real;
        step = 2;
        if (real.splits !== null) {
          waiting = { splits, idx, split, step, prev: waiting };
          splits = real.splits;
          idx = 0;
          step = 0;
          continue;
        }
      }
      ++idx;
      step = 0;
      if (!this.checkBounds(split) || !this.containsRect(split.bounds, outrec.bounds) || !this.path1InsideOwner(outrec.pts, split))
        continue;
      if (!this.isValidOwner(outrec, split)) {
        split.owner = outrec.owner;
        split.isSweepRing = false;
      }
      outrec.owner = split;
      return true;
    }
  }
};
var Clipper64 = class extends ClipperBase {
  zCallback;
  getZCallback() {
    return this.zCallback;
  }
  addPath(path, polytype, isOpen = false) {
    super.addPath(path, polytype, isOpen);
  }
  addReuseableData(reuseableData) {
    super.addReuseableData(reuseableData);
  }
  addPaths(paths, polytype, isOpen = false) {
    super.addPaths(paths, polytype, isOpen);
  }
  addSubject(paths) {
    this.addPaths(paths, PathType.Subject);
  }
  addOpenSubject(paths) {
    this.addPaths(paths, PathType.Subject, true);
  }
  addClip(paths) {
    this.addPaths(paths, PathType.Clip);
  }
  execute(clipType, fillRule, solutionOrTree, openPathsOrSolutionOpen) {
    if (Array.isArray(solutionOrTree)) {
      const solutionClosed = solutionOrTree;
      const solutionOpen = openPathsOrSolutionOpen;
      solutionClosed.length = 0;
      if (solutionOpen)
        solutionOpen.length = 0;
      this.usingPolytree = false;
      try {
        this.executeInternal(clipType, fillRule);
        if (this.succeeded)
          this.buildPaths(solutionClosed, solutionOpen || []);
      } finally {
        this.clearSolutionOnly();
      }
      return this.succeeded;
    } else {
      const polytree = solutionOrTree;
      const openPaths = openPathsOrSolutionOpen;
      polytree.clear();
      if (openPaths)
        openPaths.length = 0;
      this.usingPolytree = true;
      try {
        this.executeInternal(clipType, fillRule);
        if (this.succeeded)
          this.buildTree(polytree, openPaths || []);
      } finally {
        this.clearSolutionOnly();
      }
      return this.succeeded;
    }
  }
};
var ClipperD = class extends ClipperBase {
  zCallback;
  scale;
  invScale;
  constructor(roundingDecimalPrecision = 2) {
    super();
    InternalClipper.checkPrecision(roundingDecimalPrecision);
    this.scale = Math.pow(10, roundingDecimalPrecision);
    this.invScale = 1 / this.scale;
  }
  // TS: the callback is given the scaled integer points, as in C#; C++ scales them back
  // to PointD first. Z values of the input paths are not carried through ClipperD.
  getZCallback() {
    return this.zCallback;
  }
  scalePathDFromInt(path, scale) {
    const result = [];
    for (const pt of path) {
      result.push({
        x: pt.x * scale,
        y: pt.y * scale,
        z: pt.z || 0
      });
    }
    return result;
  }
  buildPathsD(solutionClosed, solutionOpen) {
    solutionClosed.length = 0;
    solutionOpen.length = 0;
    let i = 0;
    while (i < this.outrecList.length) {
      const outrec = this.outrecList[i++];
      if (outrec.pts === null)
        continue;
      const path = [];
      if (outrec.isOpen) {
        if (ClipperBase.buildPath(outrec.pts, this.reverseSolution, true, path)) {
          solutionOpen.push(this.scalePathDFromInt(path, this.invScale));
        }
      } else {
        this.cleanCollinear(outrec);
        if (ClipperBase.buildPath(outrec.pts, this.reverseSolution, false, path)) {
          solutionClosed.push(this.scalePathDFromInt(path, this.invScale));
        }
      }
    }
    return true;
  }
  buildTreeD(polytree, solutionOpen) {
    polytree.clear();
    solutionOpen.length = 0;
    let i = 0;
    while (i < this.outrecList.length) {
      const outrec = this.outrecList[i++];
      if (outrec.pts === null)
        continue;
      if (outrec.isOpen) {
        const openPath = [];
        if (ClipperBase.buildPath(outrec.pts, this.reverseSolution, true, openPath)) {
          solutionOpen.push(this.scalePathDFromInt(openPath, this.invScale));
        }
        continue;
      }
      if (this.checkBounds(outrec)) {
        this.recursiveCheckOwners(outrec, polytree);
      }
    }
  }
  addPath(path, polytype, isOpen = false) {
    const tmp = [path];
    this.addPaths(tmp, polytype, isOpen);
  }
  addPaths(paths, polytype, isOpen = false) {
    super.addPaths(Clipper.scalePaths64(paths, this.scale), polytype, isOpen);
  }
  addSubject(path) {
    this.addPath(path, PathType.Subject);
  }
  addOpenSubject(path) {
    this.addPath(path, PathType.Subject, true);
  }
  addClip(path) {
    this.addPath(path, PathType.Clip);
  }
  addSubjectPaths(paths) {
    this.addPaths(paths, PathType.Subject);
  }
  addOpenSubjectPaths(paths) {
    this.addPaths(paths, PathType.Subject, true);
  }
  addClipPaths(paths) {
    this.addPaths(paths, PathType.Clip);
  }
  execute(clipType, fillRule, solutionOrTree, openPathsOrSolutionOpen) {
    if (Array.isArray(solutionOrTree)) {
      const solutionClosed = solutionOrTree;
      const solutionOpen = openPathsOrSolutionOpen;
      const solClosed64 = [];
      const solOpen64 = [];
      solutionClosed.length = 0;
      if (solutionOpen)
        solutionOpen.length = 0;
      this.usingPolytree = false;
      try {
        this.executeInternal(clipType, fillRule);
        if (this.succeeded)
          this.buildPaths(solClosed64, solOpen64);
      } finally {
        this.clearSolutionOnly();
      }
      for (const path of solClosed64) {
        solutionClosed.push(this.scalePathDFromInt(path, this.invScale));
      }
      if (solutionOpen) {
        for (const path of solOpen64) {
          solutionOpen.push(this.scalePathDFromInt(path, this.invScale));
        }
      }
      return this.succeeded;
    } else {
      const polytree = solutionOrTree;
      const openPaths = openPathsOrSolutionOpen;
      polytree.clear();
      if (openPaths)
        openPaths.length = 0;
      this.usingPolytree = true;
      polytree.scale = this.scale;
      try {
        this.executeInternal(clipType, fillRule);
        if (this.succeeded)
          this.buildTreeD(polytree, openPaths || []);
      } finally {
        this.clearSolutionOnly();
      }
      return this.succeeded;
    }
  }
};
var Clipper = {
  area(path) {
    return InternalClipper.area(path);
  },
  areaD(path) {
    let a = 0;
    const cnt = path.length;
    if (cnt < 3)
      return 0;
    let prevPt = path[cnt - 1];
    for (const pt of path) {
      a += (prevPt.y + pt.y) * (prevPt.x - pt.x);
      prevPt = pt;
    }
    return a * 0.5;
  },
  scalePath64(path, scale) {
    return scalePathDTo64(path, scale);
  },
  scalePaths64(paths, scale) {
    const result = [];
    for (const path of paths) {
      result.push(Clipper.scalePath64(path, scale));
    }
    return result;
  },
  scalePathD(path, scale) {
    const result = [];
    for (const pt of path) {
      result.push({
        x: pt.x * scale,
        y: pt.y * scale
      });
    }
    return result;
  },
  scalePathsD(paths, scale) {
    const result = [];
    for (const path of paths) {
      result.push(Clipper.scalePathD(path, scale));
    }
    return result;
  }
};

// node_modules/clipper2-ts/dist/Offset.js
var JoinType;
(function(JoinType2) {
  JoinType2[JoinType2["Miter"] = 0] = "Miter";
  JoinType2[JoinType2["Square"] = 1] = "Square";
  JoinType2[JoinType2["Bevel"] = 2] = "Bevel";
  JoinType2[JoinType2["Round"] = 3] = "Round";
})(JoinType || (JoinType = {}));
var EndType;
(function(EndType2) {
  EndType2[EndType2["Polygon"] = 0] = "Polygon";
  EndType2[EndType2["Joined"] = 1] = "Joined";
  EndType2[EndType2["Butt"] = 2] = "Butt";
  EndType2[EndType2["Square"] = 3] = "Square";
  EndType2[EndType2["Round"] = 4] = "Round";
})(EndType || (EndType = {}));
function exactMagnitude(value) {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;
}
function exactArea(path) {
  const cnt = path.length;
  let minX = path[0].x, maxX = minX, minY = path[0].y, maxY = minY;
  let allSafe = true;
  for (let i = 0; i < cnt; i++) {
    const pt = path[i];
    if (pt.x < minX)
      minX = pt.x;
    else if (pt.x > maxX)
      maxX = pt.x;
    if (pt.y < minY)
      minY = pt.y;
    else if (pt.y > maxY)
      maxY = pt.y;
    if (allSafe && !(Number.isSafeInteger(pt.x) && Number.isSafeInteger(pt.y)))
      allSafe = false;
  }
  const span = Math.max(maxX - minX, maxY - minY);
  if (!allSafe || span < 67108864) {
    const limit = allSafe ? Number.MAX_SAFE_INTEGER : Infinity;
    let sum = 0;
    let px = path[cnt - 1].x - minX, py = path[cnt - 1].y - minY;
    let i = 0;
    for (; i < cnt; i++) {
      const x = path[i].x - minX, y = path[i].y - minY;
      sum += px * y - x * py;
      if (sum > limit || sum < -limit)
        break;
      px = x;
      py = y;
    }
    if (i === cnt) {
      if (sum < 0)
        return { sign: -1, twiceMagnitude: -sum };
      return { sign: sum > 0 ? 1 : 0, twiceMagnitude: sum };
    }
  }
  if (allSafe && span <= Number.MAX_SAFE_INTEGER) {
    const limit = Number.MAX_SAFE_INTEGER;
    let sum = 0, err = 0;
    let px = path[cnt - 1].x - minX, py = path[cnt - 1].y - minY;
    let i = 0;
    for (; i < cnt; i++) {
      const x = path[i].x - minX, y = path[i].y - minY;
      const p = px * y, q = x * py;
      const d = p - q;
      let bv = p - d;
      err += InternalClipper.productError(px, y, p) - InternalClipper.productError(x, py, q) + (p - (d + bv) + (bv - q));
      if (err > limit || err < -limit)
        break;
      const s = sum + d;
      bv = s - sum;
      err += sum - (s - bv) + (d - bv);
      sum = s;
      if (err > limit || err < -limit)
        break;
      px = x;
      py = y;
    }
    if (i === cnt) {
      const twice2 = BigInt(sum) + BigInt(err);
      if (twice2 < 0)
        return { sign: -1, twiceMagnitude: exactMagnitude(-twice2) };
      return { sign: twice2 > 0 ? 1 : 0, twiceMagnitude: exactMagnitude(twice2) };
    }
  }
  let twice = BigInt(0);
  for (let i = 0, j = cnt - 1; i < cnt; j = i++) {
    twice += BigInt(path[j].x) * BigInt(path[i].y) - BigInt(path[i].x) * BigInt(path[j].y);
  }
  if (twice < 0)
    return { sign: -1, twiceMagnitude: exactMagnitude(-twice) };
  return { sign: twice > 0 ? 1 : 0, twiceMagnitude: exactMagnitude(twice) };
}
function isInside(path, locate) {
  for (const pt of path) {
    const pip = locate(pt);
    if (pip !== PointInPolygonResult.IsOn)
      return pip === PointInPolygonResult.IsInside;
  }
  return true;
}
function hasVertexInside(path, locate) {
  let allOn = true;
  for (const pt of path) {
    const pip = locate(pt);
    if (pip === PointInPolygonResult.IsInside)
      return true;
    if (pip === PointInPolygonResult.IsOutside)
      allOn = false;
  }
  return allOn;
}
function isFlat(path) {
  const cnt = path.length;
  const pt0 = path[0];
  let i = 1;
  while (i < cnt && path[i].x === pt0.x && path[i].y === pt0.y)
    i++;
  if (i === cnt)
    return true;
  const pt1 = path[i];
  for (i++; i < cnt; i++) {
    if (InternalClipper.crossProductSign(pt0, pt1, path[i]) !== 0)
      return false;
  }
  return true;
}
var BoundsTree = class _BoundsTree {
  static nodeSize = 16;
  boxes;
  isActive;
  levels = [];
  constructor(boxes) {
    this.boxes = boxes;
    this.isActive = new Array(boxes.length).fill(false);
    const nodeSize = _BoundsTree.nodeSize;
    let rects = boxes;
    while (rects.length > 0) {
      const items = _BoundsTree.tileOrder(rects);
      const parents = new Array(rects.length);
      const nodes = [];
      for (let first = 0; first < items.length; first += nodeSize) {
        const count = Math.min(nodeSize, items.length - first);
        const node = {
          left: Infinity,
          top: Infinity,
          right: -Infinity,
          bottom: -Infinity,
          first,
          count,
          activeCount: 0
        };
        for (let i = first; i < first + count; i++) {
          const r = rects[items[i]];
          if (r.left < node.left)
            node.left = r.left;
          if (r.top < node.top)
            node.top = r.top;
          if (r.right > node.right)
            node.right = r.right;
          if (r.bottom > node.bottom)
            node.bottom = r.bottom;
          parents[items[i]] = nodes.length;
        }
        nodes.push(node);
      }
      this.levels.push({ items, parents, nodes });
      if (nodes.length === 1)
        break;
      rects = nodes;
    }
  }
  setActive(box, isActive) {
    if (this.isActive[box] === isActive)
      return;
    this.isActive[box] = isActive;
    let item = box;
    for (const level of this.levels) {
      item = level.parents[item];
      level.nodes[item].activeCount += isActive ? 1 : -1;
    }
  }
  // calls fn with the index of every box that meets, or of every active one, where meets must
  // also hold for every box enclosing one that it holds for
  query(meets, fn, activeOnly = false) {
    const levels = this.levels;
    if (levels.length === 0)
      return;
    const stackLevel = [];
    const stackNode = [];
    const top = levels.length - 1;
    for (let i = 0; i < levels[top].nodes.length; i++) {
      stackLevel.push(top);
      stackNode.push(i);
    }
    while (stackLevel.length > 0) {
      const levelIdx = stackLevel.pop();
      const level = levels[levelIdx];
      const node = level.nodes[stackNode.pop()];
      if (activeOnly && node.activeCount === 0 || !meets(node))
        continue;
      for (let i = node.first; i < node.first + node.count; i++) {
        const item = level.items[i];
        if (levelIdx > 0) {
          stackLevel.push(levelIdx - 1);
          stackNode.push(item);
        } else if ((!activeOnly || this.isActive[item]) && meets(this.boxes[item])) {
          fn(item);
        }
      }
    }
  }
  // sorts by x into vertical slices about as many as there are tiles per slice, then by y
  static tileOrder(rects) {
    const cnt = rects.length;
    const nodeSize = _BoundsTree.nodeSize;
    const midX = new Array(cnt);
    const midY = new Array(cnt);
    const order = new Array(cnt);
    for (let i = 0; i < cnt; i++) {
      midX[i] = rects[i].left / 2 + rects[i].right / 2;
      midY[i] = rects[i].top / 2 + rects[i].bottom / 2;
      order[i] = i;
    }
    order.sort((a, b) => midX[a] - midX[b]);
    const tiles = Math.floor((cnt + nodeSize - 1) / nodeSize);
    const slices = Math.ceil(Math.sqrt(tiles));
    const sliceLen = Math.floor((tiles + slices - 1) / slices) * nodeSize;
    if (sliceLen >= cnt)
      return order.sort((a, b) => midY[a] - midY[b]);
    const result = [];
    for (let first = 0; first < cnt; first += sliceLen) {
      const slice = order.slice(first, Math.min(first + sliceLen, cnt));
      slice.sort((a, b) => midY[a] - midY[b]);
      for (const i of slice)
        result.push(i);
    }
    return result;
  }
};
var PolygonLocator = class {
  indexes;
  constructor(count) {
    this.indexes = new Array(count);
  }
  locate(pt, polygon, polygonIdx) {
    if (polygon.length <= StripeIndex.defaultThreshold)
      return InternalClipper.pointInPolygon(pt, polygon);
    let index = this.indexes[polygonIdx];
    if (index === void 0) {
      index = new StripeIndex();
      index.buildFromPath(polygon);
      this.indexes[polygonIdx] = index;
    }
    return index.empty ? InternalClipper.pointInPolygon(pt, polygon) : index.pointInPolygon(pt);
  }
};
var Group = class {
  inPaths;
  joinType;
  endType;
  areas = [];
  // of each path in a polygon group
  outerIdx = 0;
  // the largest closed path
  outerSign = 0;
  // sign of the largest closed path's area, 0 if none
  isStray = null;
  // holes no outer encloses, null if there are none
  pathsReversed = false;
  constructor(paths, joinType, endType = EndType.Polygon) {
    this.joinType = joinType;
    this.endType = endType;
    const isJoined = endType === EndType.Polygon || endType === EndType.Joined;
    this.inPaths = [];
    for (const path of paths) {
      const stripped = ClipperOffset.stripDuplicates(path, isJoined);
      for (const pt of stripped) {
        if (!(Math.abs(pt.x) <= Number.MAX_SAFE_INTEGER && Math.abs(pt.y) <= Number.MAX_SAFE_INTEGER)) {
          throw new RangeError("ClipperOffset: path coordinates must be finite and within Number.MAX_SAFE_INTEGER");
        }
      }
      if (stripped.length > 0)
        this.inPaths.push(stripped);
    }
    if (endType !== EndType.Polygon)
      return;
    let largest = 0;
    for (let i = 0; i < this.inPaths.length; i++) {
      const a = exactArea(this.inPaths[i]);
      this.areas.push(a);
      if (a.twiceMagnitude > largest) {
        largest = a.twiceMagnitude;
        this.outerSign = a.sign;
        this.outerIdx = i;
      }
    }
  }
  isStrayPath(pathIdx) {
    return this.isStray !== null && this.isStray[pathIdx];
  }
};
var ClipperOffset = class _ClipperOffset {
  static Tolerance = 1e-12;
  // Clipper2 approximates arcs by using series of relatively short straight
  //line segments. And logically, shorter line segments will produce better arc
  // approximations. But very short segments can degrade performance, usually
  // with little or no discernable improvement in curve quality. Very short
  // segments can even detract from curve quality, due to the effects of integer
  // rounding. Since there isn't an optimal number of line segments for any given
  // arc radius (that perfectly balances curve approximation with performance),
  // arc tolerance is user defined. Nevertheless, when the user doesn't define
  // an arc tolerance (ie leaves alone the 0 default value), the calculated
  // default arc tolerance (offset_radius / 500) generally produces good (smooth)
  // arc approximations without producing excessively small segment lengths.
  // See also: https://www.angusj.com/clipper2/Docs/Trigonometry.htm
  static arc_const = 2e-3;
  // <-- 1/500
  // clamping caps a full circle's arc steps here, which still builds an arc of any delta
  static clampedStepsPer360 = 1048576;
  // 2^20
  groupList = [];
  pathOut = [];
  normals = [];
  solution = [];
  solutionTree = null;
  groupDelta = 0;
  //*0.5 for open paths; *-1.0 for negative areas
  delta = 0;
  mitLimSqr = 0;
  stepsPerRad = 0;
  stepSin = 0;
  stepCos = 0;
  joinType = JoinType.Bevel;
  arcTolerance = 0;
  mergeGroups = true;
  miterLimit = 2;
  preserveCollinear = false;
  reverseSolution = false;
  // Enable only when the combined input winds nowhere negatively after group orientation, as for any boolean
  // result. Growing round offsets then emit some concave joins as the single point where their offset edges
  // cross. That rounds differently, so boundaries may move by about a unit and features narrower than that may
  // open or close. Such a join keeps its vertex's z and skips the Z callback.
  nonNegativeInput = false;
  // Enable to clamp what would otherwise throw a RangeError. A delta beyond Number.MAX_SAFE_INTEGER, from execute
  // or the delta callback, keeps its sign at that magnitude. Output coordinates beyond it saturate to it, which can
  // cut across the region where an edge left the range. Arc steps are capped at a rate of 2^20 per full circle, so
  // arcs can be coarser than arcTolerance asks. A NaN delta can't be clamped and still throws.
  clampToRange = false;
  // concave round joins are emitted as crossings in this execute
  concaveCrossings = false;
  zCallback;
  deltaCallback = null;
  constructor(miterLimit = 2, arcTolerance = 0, preserveCollinear = false, reverseSolution = false) {
    this.miterLimit = miterLimit;
    this.arcTolerance = arcTolerance;
    this.mergeGroups = true;
    this.preserveCollinear = preserveCollinear;
    this.reverseSolution = reverseSolution;
  }
  clear() {
    this.groupList.length = 0;
  }
  // Internal Z callback that implements default Z handling before calling user callback
  ZCB = (bot1, top1, bot2, top2, intersectPt) => {
    if ((bot1.z || 0) !== 0 && (bot1.z === bot2.z || bot1.z === top2.z)) {
      intersectPt.z = bot1.z;
    } else if ((bot2.z || 0) !== 0 && bot2.z === top1.z) {
      intersectPt.z = bot2.z;
    } else if ((top1.z || 0) !== 0 && top1.z === top2.z) {
      intersectPt.z = top1.z;
    } else if (this.zCallback) {
      this.zCallback(bot1, top1, bot2, top2, intersectPt);
    }
  };
  addPath(path, joinType, endType) {
    if (path.length === 0)
      return;
    const pp = [path];
    this.addPaths(pp, joinType, endType);
  }
  addPaths(paths, joinType, endType) {
    if (paths.length === 0)
      return;
    this.groupList.push(new Group(paths, joinType, endType));
  }
  setGroupOrientations() {
    const groups = this.groupList;
    let hasCcw = false, hasCw = false, hasHoles = false;
    for (const g of groups) {
      g.pathsReversed = g.outerSign < 0;
      g.isStray = null;
      hasCcw = hasCcw || g.outerSign > 0;
      hasCw = hasCw || g.outerSign < 0;
      for (let j = 0; j < g.areas.length && !hasHoles; j++) {
        const sign = g.areas[j].sign;
        hasHoles = sign !== 0 && sign !== g.outerSign;
      }
    }
    const isMixed = hasCcw && hasCw;
    if (!isMixed && !hasHoles)
      return;
    const sizes = [];
    const groupIdxs = [];
    const pathIdxs = [];
    const bounds = [];
    const groupEnds = [];
    const outerRefs = new Array(groups.length).fill(0);
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      for (let j = 0; j < g.areas.length; j++) {
        if (g.areas[j].sign === 0)
          continue;
        if (j === g.outerIdx)
          outerRefs[i] = sizes.length;
        sizes.push(g.areas[j].twiceMagnitude);
        groupIdxs.push(i);
        pathIdxs.push(j);
        bounds.push(InternalClipper.getBounds(g.inPaths[j]));
      }
      groupEnds.push(sizes.length);
    }
    const cnt = sizes.length;
    const order = new Array(cnt);
    for (let i = 0; i < cnt; i++)
      order[i] = i;
    const isGroupOuter = (i) => pathIdxs[i] === groups[groupIdxs[i]].outerIdx;
    if (isMixed) {
      order.sort((a, b) => {
        if (sizes[a] > sizes[b])
          return -1;
        if (sizes[a] < sizes[b])
          return 1;
        const oa = isGroupOuter(a), ob = isGroupOuter(b);
        return oa === ob ? 0 : oa ? -1 : 1;
      });
    }
    const pathOf = (i) => groups[groupIdxs[i]].inPaths[pathIdxs[i]];
    const signOf = (i) => groups[groupIdxs[i]].areas[pathIdxs[i]].sign;
    const isOuter = (i) => signOf(i) < 0 === groups[groupIdxs[i]].pathsReversed;
    let tree = null;
    const getTree = () => {
      if (tree !== null)
        return tree;
      tree = new BoundsTree(bounds);
      for (let i = 0; i < cnt; i++)
        tree.setActive(i, isOuter(i));
      return tree;
    };
    const locator = new PolygonLocator(cnt);
    const locateIn = (i) => (pt) => locator.locate(pt, pathOf(i), i);
    for (const k of order) {
      const groupIdx = groupIdxs[k];
      const g = groups[groupIdx];
      const path = pathOf(k);
      const pb = bounds[k];
      if (pathIdxs[k] === g.outerIdx) {
        if (!isMixed)
          continue;
        const enclosers = [];
        getTree().query((r) => pb.left >= r.left && pb.right <= r.right && pb.top >= r.top && pb.bottom <= r.bottom, (i) => {
          if (groupIdxs[i] !== groupIdx && sizes[i] > sizes[k] && !groups[groupIdxs[i]].isStrayPath(pathIdxs[i]))
            enclosers.push(i);
        });
        enclosers.sort((a, b) => sizes[a] < sizes[b] ? -1 : sizes[a] > sizes[b] ? 1 : 0);
        let innermost = cnt;
        let isHole = false;
        for (const i of enclosers) {
          if (innermost < cnt && sizes[i] > sizes[innermost])
            break;
          if (!isInside(path, locateIn(i)))
            continue;
          innermost = i;
          if (isOuter(i) && signOf(i) !== g.outerSign)
            isHole = true;
        }
        if (!isHole)
          continue;
        g.pathsReversed = !g.pathsReversed;
        const t = getTree();
        for (let i = groupIdx > 0 ? groupEnds[groupIdx - 1] : 0; i < groupEnds[groupIdx]; i++) {
          t.setActive(i, isOuter(i));
        }
        continue;
      }
      if (isOuter(k))
        continue;
      const ownOuter = outerRefs[groupIdx];
      const ob = bounds[ownOuter];
      let isEnclosed = isOuter(ownOuter) && Math.max(ob.left, pb.left) <= Math.min(ob.right, pb.right) && Math.max(ob.top, pb.top) <= Math.min(ob.bottom, pb.bottom) && hasVertexInside(path, locateIn(ownOuter));
      if (!isEnclosed) {
        getTree().query((r) => !isEnclosed && Math.max(r.left, pb.left) <= Math.min(r.right, pb.right) && Math.max(r.top, pb.top) <= Math.min(r.bottom, pb.bottom), (i) => {
          if (sizes[i] >= sizes[k])
            isEnclosed = hasVertexInside(path, locateIn(i));
        }, true);
      }
      if (isEnclosed)
        continue;
      if (g.isStray === null)
        g.isStray = new Array(g.inPaths.length).fill(false);
      g.isStray[pathIdxs[k]] = true;
    }
  }
  initClipper(c) {
    c.preserveCollinear = this.preserveCollinear;
    c.zCallback = this.ZCB;
  }
  // TS: a failed offset throws, where C++ sets an error code, and leaves its solution empty
  fail(message) {
    this.solution.length = 0;
    throw new RangeError(message);
  }
  // a delta that isn't finite, or that passes the safe integer limit, has no offset. Clamping keeps its sign at the
  // largest valid magnitude, but a NaN has no magnitude to clamp, so it fails either way
  checkDelta(delta) {
    if (Math.abs(delta) <= Number.MAX_SAFE_INTEGER)
      return delta;
    if (this.clampToRange && !Number.isNaN(delta)) {
      return delta < 0 ? -Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    }
    return this.fail("ClipperOffset: delta must be finite and within Number.MAX_SAFE_INTEGER");
  }
  // TS: an arc of more steps than InternalClipper.maxArcSteps fails the offset
  checkArcSteps(steps) {
    if (!(steps <= InternalClipper.maxArcSteps)) {
      this.fail("ClipperOffset: arcTolerance is too small for this delta, an arc would need more than 2^22 steps");
    }
    return steps;
  }
  // the unions that tidy an offset need its points within the safe integer limit,
  // which a large delta or miter can carry them past. Clamping saturates each coordinate beyond it instead.
  // Only points the offset made can be out of range, so no point of the input is changed
  checkCoordRange(paths, from) {
    const limit = Number.MAX_SAFE_INTEGER;
    for (let i = from; i < paths.length; i++) {
      const path = paths[i];
      for (let j = 0; j < path.length; j++) {
        const pt = path[j];
        if (Math.abs(pt.x) <= limit && Math.abs(pt.y) <= limit)
          continue;
        if (!this.clampToRange || Number.isNaN(pt.x) || Number.isNaN(pt.y)) {
          this.fail("ClipperOffset: the offset passes Number.MAX_SAFE_INTEGER");
        }
        pt.x = _ClipperOffset.clampCoord(pt.x);
        pt.y = _ClipperOffset.clampCoord(pt.y);
      }
    }
  }
  static clampCoord(v) {
    return v > Number.MAX_SAFE_INTEGER ? Number.MAX_SAFE_INTEGER : v < -Number.MAX_SAFE_INTEGER ? -Number.MAX_SAFE_INTEGER : v;
  }
  keepGrownRegions() {
    this.checkCoordRange(this.solution, this.solution.length - 1);
    const c = new Clipper64();
    this.initClipper(c);
    c.addSubject([this.solution.pop()]);
    const grown = [];
    c.execute(ClipType.Union, FillRule.Positive, grown);
    for (const path of grown)
      this.solution.push(path);
  }
  executeInternal(delta) {
    delta = this.checkDelta(delta);
    if (this.groupList.length === 0)
      return;
    this.setGroupOrientations();
    const openPaths = [];
    if (Math.abs(delta) < 0.5) {
      for (const group of this.groupList) {
        if (group.endType !== EndType.Polygon) {
          for (const path of group.inPaths)
            openPaths.push(path);
          continue;
        }
        for (let i = 0; i < group.inPaths.length; i++) {
          if (group.isStrayPath(i))
            continue;
          const path = group.inPaths[i];
          this.solution.push(group.pathsReversed ? [...path].reverse() : path);
        }
      }
    } else {
      this.delta = delta;
      this.concaveCrossings = this.nonNegativeInput && delta > 0 && delta < 17592186044416 && // 2^44
      this.deltaCallback === null && this.groupList.every((g) => g.joinType === JoinType.Round && g.endType === EndType.Polygon);
      this.mitLimSqr = this.miterLimit <= 1 ? 2 : 2 / _ClipperOffset.sqr(this.miterLimit);
      for (const group of this.groupList) {
        this.doGroupOffset(group);
      }
      this.checkCoordRange(this.solution, 0);
    }
    if (this.solution.length > 0) {
      const c = new Clipper64();
      this.initClipper(c);
      c.reverseSolution = this.reverseSolution;
      c.addSubject(this.solution);
      if (this.solutionTree !== null) {
        c.execute(ClipType.Union, FillRule.Positive, this.solutionTree);
      } else {
        c.execute(ClipType.Union, FillRule.Positive, this.solution);
      }
    }
    if (this.solutionTree === null) {
      for (const path of openPaths)
        this.solution.push(path);
    }
  }
  execute(delta, solutionOrTree) {
    if (Array.isArray(solutionOrTree)) {
      const solution = solutionOrTree;
      solution.length = 0;
      this.solution = solution;
      this.solutionTree = null;
      this.executeInternal(delta);
    } else {
      const solutionTree = solutionOrTree;
      solutionTree.clear();
      this.solutionTree = solutionTree;
      this.solution = [];
      this.executeInternal(delta);
    }
  }
  executeWithCallback(deltaCallback, solution) {
    this.deltaCallback = deltaCallback;
    this.execute(1, solution);
  }
  static getUnitNormal(pt1, pt2) {
    const dx = pt2.x - pt1.x;
    const dy = pt2.y - pt1.y;
    if (dx === 0 && dy === 0)
      return { x: 0, y: 0 };
    const f = 1 / Math.sqrt(dx * dx + dy * dy);
    return {
      x: dy * f,
      y: -dx * f
    };
  }
  static translatePoint(pt, dx, dy) {
    return { x: pt.x + dx, y: pt.y + dy, z: pt.z };
  }
  static reflectPoint(pt, pivot) {
    return { x: pivot.x + (pivot.x - pt.x), y: pivot.y + (pivot.y - pt.y), z: pt.z };
  }
  static almostZero(value, epsilon = 1e-3) {
    return Math.abs(value) < epsilon;
  }
  static hypotenuse(x, y) {
    return Math.sqrt(x * x + y * y);
  }
  static normalizeVector(vec) {
    const h = _ClipperOffset.hypotenuse(vec.x, vec.y);
    if (_ClipperOffset.almostZero(h))
      return { x: 0, y: 0 };
    const inverseHypot = 1 / h;
    return { x: vec.x * inverseHypot, y: vec.y * inverseHypot };
  }
  static getAvgUnitVector(vec1, vec2) {
    return _ClipperOffset.normalizeVector({ x: vec1.x + vec2.x, y: vec1.y + vec2.y });
  }
  // Intersection of the cap segment pt1..pt2 with the line through pt3 and pt4,
  // clamped to the cap segment as in C++ (GetLineIntersectPt).
  // The lines are only parallel for collinear edges, which offsetPoint
  // sends to doMiter, so the ptQ fallback is a safeguard.
  static squareIntersect(pt1, pt2, pt3, pt4, ptQ) {
    const res = InternalClipper.getLineIntersectPtD(pt1, pt2, pt3, pt4);
    const pt = res.success ? res.ip : { x: ptQ.x, y: ptQ.y };
    pt.z = ptQ.z;
    return pt;
  }
  getPerpendic(pt, norm) {
    return {
      x: InternalClipper.roundAwayFromZero(pt.x + norm.x * this.groupDelta),
      y: InternalClipper.roundAwayFromZero(pt.y + norm.y * this.groupDelta),
      z: pt.z || 0
    };
  }
  getPerpendicD(pt, norm) {
    return {
      x: pt.x + norm.x * this.groupDelta,
      y: pt.y + norm.y * this.groupDelta,
      z: pt.z || 0
    };
  }
  doBevel(path, j, k) {
    let pt1, pt2;
    const pjz = path[j].z || 0;
    if (j === k) {
      const absDelta = Math.abs(this.groupDelta);
      pt1 = {
        x: InternalClipper.roundAwayFromZero(path[j].x - absDelta * this.normals[j].x),
        y: InternalClipper.roundAwayFromZero(path[j].y - absDelta * this.normals[j].y),
        z: pjz
      };
      pt2 = {
        x: InternalClipper.roundAwayFromZero(path[j].x + absDelta * this.normals[j].x),
        y: InternalClipper.roundAwayFromZero(path[j].y + absDelta * this.normals[j].y),
        z: pjz
      };
    } else {
      pt1 = {
        x: InternalClipper.roundAwayFromZero(path[j].x + this.groupDelta * this.normals[k].x),
        y: InternalClipper.roundAwayFromZero(path[j].y + this.groupDelta * this.normals[k].y),
        z: pjz
      };
      pt2 = {
        x: InternalClipper.roundAwayFromZero(path[j].x + this.groupDelta * this.normals[j].x),
        y: InternalClipper.roundAwayFromZero(path[j].y + this.groupDelta * this.normals[j].y),
        z: pjz
      };
    }
    this.pathOut.push(pt1);
    this.pathOut.push(pt2);
  }
  // (rounded as the other joins round, without the range check of Point64Utils.fromPointD,
  // so a square join doesn't throw where the others carry on, and as in C++)
  static roundPoint(pt) {
    return Point64Utils.create(pt.x, pt.y, pt.z || 0);
  }
  doSquare(path, j, k) {
    let vec;
    if (j === k) {
      vec = { x: this.normals[j].y, y: -this.normals[j].x };
    } else {
      vec = _ClipperOffset.getAvgUnitVector({ x: -this.normals[k].y, y: this.normals[k].x }, { x: this.normals[j].y, y: -this.normals[j].x });
    }
    const absDelta = Math.abs(this.groupDelta);
    let ptQ = { x: path[j].x, y: path[j].y, z: path[j].z || 0 };
    ptQ = _ClipperOffset.translatePoint(ptQ, absDelta * vec.x, absDelta * vec.y);
    const pt1 = _ClipperOffset.translatePoint(ptQ, this.groupDelta * vec.y, this.groupDelta * -vec.x);
    const pt2 = _ClipperOffset.translatePoint(ptQ, this.groupDelta * -vec.y, this.groupDelta * vec.x);
    const pt3 = this.getPerpendicD(path[k], this.normals[k]);
    if (j === k) {
      const pt4 = {
        x: pt3.x + vec.x * this.groupDelta,
        y: pt3.y + vec.y * this.groupDelta
      };
      const pt = _ClipperOffset.squareIntersect(pt1, pt2, pt3, pt4, ptQ);
      this.pathOut.push(_ClipperOffset.roundPoint(_ClipperOffset.reflectPoint(pt, ptQ)));
      this.pathOut.push(_ClipperOffset.roundPoint(pt));
    } else {
      const pt4 = this.getPerpendicD(path[j], this.normals[k]);
      const pt = _ClipperOffset.squareIntersect(pt1, pt2, pt3, pt4, ptQ);
      this.pathOut.push(_ClipperOffset.roundPoint(pt));
      this.pathOut.push(_ClipperOffset.roundPoint(_ClipperOffset.reflectPoint(pt, ptQ)));
    }
  }
  doMiter(path, j, k, cosA) {
    const q = this.groupDelta / (cosA + 1);
    this.pathOut.push({
      x: InternalClipper.roundAwayFromZero(path[j].x + (this.normals[k].x + this.normals[j].x) * q),
      y: InternalClipper.roundAwayFromZero(path[j].y + (this.normals[k].y + this.normals[j].y) * q),
      z: path[j].z || 0
    });
  }
  setArcSteps(delta) {
    const absDelta = Math.abs(delta);
    const arcTol = this.arcTolerance > _ClipperOffset.Tolerance ? Math.min(absDelta, this.arcTolerance) : absDelta * _ClipperOffset.arc_const;
    let stepsPer360 = Math.min(Math.PI / Math.acos(1 - arcTol / absDelta), absDelta * Math.PI);
    if (this.clampToRange && stepsPer360 > _ClipperOffset.clampedStepsPer360)
      stepsPer360 = _ClipperOffset.clampedStepsPer360;
    this.stepSin = Math.sin(2 * Math.PI / stepsPer360);
    this.stepCos = Math.cos(2 * Math.PI / stepsPer360);
    if (delta < 0)
      this.stepSin = -this.stepSin;
    this.stepsPerRad = stepsPer360 / (2 * Math.PI);
  }
  doRound(path, j, k, angle) {
    if (this.deltaCallback !== null)
      this.setArcSteps(this.groupDelta);
    const steps = this.checkArcSteps(Math.ceil(this.stepsPerRad * Math.abs(angle)));
    const pt = path[j];
    const ptz = pt.z || 0;
    let offsetVec = { x: this.normals[k].x * this.groupDelta, y: this.normals[k].y * this.groupDelta };
    if (j === k)
      PointDUtils.negate(offsetVec);
    this.pathOut.push({
      x: InternalClipper.roundAwayFromZero(pt.x + offsetVec.x),
      y: InternalClipper.roundAwayFromZero(pt.y + offsetVec.y),
      z: ptz
    });
    for (let i = 1; i < steps; i++) {
      offsetVec = {
        x: offsetVec.x * this.stepCos - this.stepSin * offsetVec.y,
        y: offsetVec.x * this.stepSin + offsetVec.y * this.stepCos
      };
      this.pathOut.push({
        x: InternalClipper.roundAwayFromZero(pt.x + offsetVec.x),
        y: InternalClipper.roundAwayFromZero(pt.y + offsetVec.y),
        z: ptz
      });
    }
    this.pathOut.push(this.getPerpendic(path[j], this.normals[j]));
  }
  buildNormals(path) {
    const cnt = path.length;
    this.normals.length = 0;
    if (cnt === 0)
      return;
    for (let i = 0; i < cnt - 1; i++) {
      this.normals.push(_ClipperOffset.getUnitNormal(path[i], path[i + 1]));
    }
    this.normals.push(_ClipperOffset.getUnitNormal(path[cnt - 1], path[0]));
  }
  offsetPoint(group, path, j, k) {
    if (Point64Utils.equals(path[j], path[k]))
      return;
    let sinA = InternalClipper.crossProductD(this.normals[j], this.normals[k]);
    const cosA = InternalClipper.dotProductD(this.normals[j], this.normals[k]);
    if (sinA > 1)
      sinA = 1;
    else if (sinA < -1)
      sinA = -1;
    if (this.deltaCallback !== null) {
      this.groupDelta = this.checkDelta(this.deltaCallback(path, this.normals, j, k));
      if (group.pathsReversed)
        this.groupDelta = -this.groupDelta;
    }
    if (Math.abs(this.groupDelta) <= _ClipperOffset.Tolerance) {
      this.pathOut.push(path[j]);
      return;
    }
    const concave = cosA > -0.999 ? sinA * this.groupDelta < 0 : group.endType === EndType.Polygon && InternalClipper.crossProductSign(path[k], path[j], path[j + 1 === path.length ? 0 : j + 1]) * this.groupDelta < 0;
    if (concave) {
      this.pathOut.push(this.getPerpendic(path[j], this.normals[k]));
      this.pathOut.push(path[j]);
      this.pathOut.push(this.getPerpendic(path[j], this.normals[j]));
    } else if (cosA > 0.999 && this.joinType !== JoinType.Round) {
      this.doMiter(path, j, k, cosA);
    } else {
      switch (this.joinType) {
        // miter unless the angle is sufficiently acute to exceed ML
        case JoinType.Miter:
          if (cosA > this.mitLimSqr - 1) {
            this.doMiter(path, j, k, cosA);
          } else {
            this.doSquare(path, j, k);
          }
          break;
        case JoinType.Round:
          this.doRound(path, j, k, Math.atan2(sinA, cosA));
          break;
        case JoinType.Bevel:
          this.doBevel(path, j, k);
          break;
        default:
          this.doSquare(path, j, k);
          break;
      }
    }
  }
  offsetPolygon(group, path) {
    this.pathOut = [];
    const cnt = path.length;
    const shrinking = group.outerSign !== 0 && this.delta < 0 && this.delta > -17592186044416 && // -2^44
    this.deltaCallback === null;
    if ((shrinking || this.concaveCrossings) && cnt >= 3) {
      this.offsetPolygonCrossings(group, path);
    } else {
      let prev = cnt - 1;
      for (let i = 0; i < cnt; i++) {
        this.offsetPoint(group, path, i, prev);
        prev = i;
      }
    }
    if (group.pathsReversed)
      this.pathOut.reverse();
    this.solution.push(this.pathOut);
  }
  // how far each edge must reach past vertex j for its concave join to become the crossing
  // of the two offset edges, 0 if it can't
  crossingReach(path, j, k) {
    const sinA = InternalClipper.crossProductD(this.normals[j], this.normals[k]);
    const cosA = InternalClipper.dotProductD(this.normals[j], this.normals[k]);
    if (sinA * this.groupDelta >= 0 || cosA < 0)
      return 0;
    const absDelta = Math.abs(this.groupDelta);
    if (!this.concaveCrossings && absDelta * (1 - cosA) >= 2)
      return 0;
    const limit = 4503599627370496 - 2 * absDelta;
    const next = path[j + 1 === path.length ? 0 : j + 1];
    const pj = path[j];
    const pk = path[k];
    if (!(Math.abs(pk.x) < limit && Math.abs(pk.y) < limit && Math.abs(pj.x) < limit && Math.abs(pj.y) < limit && Math.abs(next.x) < limit && Math.abs(next.y) < limit))
      return 0;
    return Math.abs(this.groupDelta * sinA) + 1;
  }
  // Before rounding, both incident strips cover a concave join's loop, so dropping it leaves the region unchanged
  // unless another path's offset winds there. The reach sums stop two dropped loops relying on one strip.
  offsetPolygonCrossings(group, path) {
    const n = path.length;
    const reachFirst = this.crossingReach(path, 0, n - 1);
    let reachK = this.crossingReach(path, n - 1, n - 2);
    let reachJ = reachFirst;
    for (let j = 0, k = n - 1; j < n; k = j, j++) {
      const next = j + 1 === n ? 0 : j + 1;
      const reachNext = next !== 0 ? this.crossingReach(path, next, j) : reachFirst;
      const kx = path[j].x - path[k].x;
      const ky = path[j].y - path[k].y;
      const nx = path[next].x - path[j].x;
      const ny = path[next].y - path[j].y;
      if (reachJ > 0 && reachK + reachJ <= Math.sqrt(kx * kx + ky * ky) && reachJ + reachNext <= Math.sqrt(nx * nx + ny * ny)) {
        this.doMiter(path, j, k, InternalClipper.dotProductD(this.normals[j], this.normals[k]));
      } else {
        this.offsetPoint(group, path, j, k);
      }
      reachK = reachJ;
      reachJ = reachNext;
    }
  }
  offsetOpenJoined(group, path) {
    this.offsetPolygon(group, path);
    const reversePath2 = [...path].reverse();
    this.buildNormals(reversePath2);
    this.offsetPolygon(group, reversePath2);
  }
  offsetOpenPath(group, path, endType) {
    this.pathOut = [];
    const highI = path.length - 1;
    if (this.deltaCallback !== null) {
      this.groupDelta = this.checkDelta(this.deltaCallback(path, this.normals, 0, 0));
    }
    if (Math.abs(this.groupDelta) <= _ClipperOffset.Tolerance) {
      this.pathOut.push(path[0]);
    } else {
      switch (endType) {
        case EndType.Butt:
          this.doBevel(path, 0, 0);
          break;
        case EndType.Round:
          this.doRound(path, 0, 0, Math.PI);
          break;
        default:
          this.doSquare(path, 0, 0);
          break;
      }
    }
    for (let i = 1, k = 0; i < highI; i++) {
      this.offsetPoint(group, path, i, k);
      k = i;
    }
    for (let i = highI; i > 0; i--) {
      this.normals[i] = { x: -this.normals[i - 1].x, y: -this.normals[i - 1].y };
    }
    this.normals[0] = this.normals[highI];
    if (this.deltaCallback !== null) {
      this.groupDelta = this.checkDelta(this.deltaCallback(path, this.normals, highI, highI));
    }
    if (Math.abs(this.groupDelta) <= _ClipperOffset.Tolerance) {
      this.pathOut.push(path[highI]);
    } else {
      switch (endType) {
        case EndType.Butt:
          this.doBevel(path, highI, highI);
          break;
        case EndType.Round:
          this.doRound(path, highI, highI, Math.PI);
          break;
        default:
          this.doSquare(path, highI, highI);
          break;
      }
    }
    for (let i = highI - 1, k = highI; i > 0; i--) {
      this.offsetPoint(group, path, i, k);
      k = i;
    }
    this.solution.push(this.pathOut);
  }
  doGroupOffset(group) {
    if (group.endType === EndType.Polygon) {
      const delta = group.outerSign !== 0 ? this.delta : Math.abs(this.delta);
      this.groupDelta = group.pathsReversed ? -delta : delta;
    } else {
      this.groupDelta = Math.abs(this.delta);
    }
    this.joinType = group.joinType;
    if (group.joinType === JoinType.Round || group.endType === EndType.Round) {
      this.setArcSteps(this.groupDelta);
    }
    this.concaveCrossings = this.concaveCrossings && this.stepsPerRad * Math.PI >= 2;
    for (let pathIdx = 0; pathIdx < group.inPaths.length; pathIdx++) {
      if (group.isStrayPath(pathIdx))
        continue;
      const pathIn = group.inPaths[pathIdx];
      this.pathOut = [];
      const cnt = pathIn.length;
      if (cnt === 0)
        continue;
      this.buildNormals(pathIn);
      if (cnt === 1) {
        const pt = pathIn[0];
        let pointDelta = group.endType === EndType.Polygon ? this.delta : Math.abs(this.delta);
        if (this.deltaCallback !== null) {
          pointDelta = this.checkDelta(this.deltaCallback(pathIn, this.normals, 0, 0));
          this.groupDelta = group.pathsReversed ? -pointDelta : pointDelta;
        }
        if (pointDelta < 1)
          continue;
        const ptz = pt.z || 0;
        if (group.joinType === JoinType.Round) {
          if (this.deltaCallback !== null)
            this.setArcSteps(this.groupDelta);
          const radius = Math.abs(this.groupDelta);
          let steps = this.checkArcSteps(Math.ceil(this.stepsPerRad * 2 * Math.PI));
          if (this.clampToRange) {
            steps = Math.min(steps > 2 ? steps : Math.max(3, Math.trunc(Math.PI * Math.sqrt(radius))), _ClipperOffset.clampedStepsPer360);
          }
          this.pathOut = _ClipperOffset.ellipse(pt, radius, radius, steps);
          if (this.pathOut.length === 0) {
            if (!this.clampToRange)
              this.fail("ClipperOffset: the offset passes Number.MAX_SAFE_INTEGER");
            for (const p of _ClipperOffset.ellipse({ x: 0, y: 0 }, radius, radius, steps)) {
              this.pathOut.push({
                x: _ClipperOffset.clampCoord(InternalClipper.roundAwayFromZero(pt.x + p.x)),
                y: _ClipperOffset.clampCoord(InternalClipper.roundAwayFromZero(pt.y + p.y))
              });
            }
          }
          if (ptz !== 0)
            for (let i = 0; i < this.pathOut.length; i++)
              this.pathOut[i].z = ptz;
        } else {
          const d = Math.ceil(Math.abs(this.groupDelta));
          const r = { left: pt.x - d, top: pt.y - d, right: pt.x + d, bottom: pt.y + d };
          this.pathOut = [
            { x: r.left, y: r.top, z: ptz },
            { x: r.right, y: r.top, z: ptz },
            { x: r.right, y: r.bottom, z: ptz },
            { x: r.left, y: r.bottom, z: ptz }
          ];
        }
        this.solution.push(this.pathOut);
        continue;
      }
      let endType = group.endType;
      if (cnt === 2 && endType === EndType.Joined) {
        endType = group.joinType === JoinType.Round ? EndType.Round : EndType.Square;
      }
      switch (endType) {
        case EndType.Polygon: {
          const flat = group.areas[pathIdx].sign === 0 && isFlat(pathIn);
          if (flat && this.deltaCallback === null && this.delta < 0)
            break;
          this.offsetPolygon(group, pathIn);
          if (flat && this.deltaCallback !== null)
            this.keepGrownRegions();
          break;
        }
        case EndType.Joined:
          this.offsetOpenJoined(group, pathIn);
          break;
        default:
          this.offsetOpenPath(group, pathIn, endType);
          break;
      }
    }
  }
  static stripDuplicates(path, isClosedPath) {
    return stripDuplicates64(path, isClosedPath);
  }
  static sqr(val) {
    return val * val;
  }
  static ellipse(center, radiusX, radiusY = 0, steps = 0) {
    return ellipse64(center, radiusX, radiusY, steps);
  }
};

// node_modules/clipper2-ts/dist/Clipper.js
var B22 = BigInt(2);
function intersectD(subject, clip, fillRule, precision = 2) {
  return booleanOpD(ClipType.Intersection, subject, clip, fillRule, precision);
}
function unionD(subject, clipOrFillRule, fillRuleOrPrecision, precision) {
  if (typeof clipOrFillRule === "number") {
    return booleanOpD(ClipType.Union, subject, null, clipOrFillRule, fillRuleOrPrecision ?? 2);
  } else {
    return booleanOpD(ClipType.Union, subject, clipOrFillRule, fillRuleOrPrecision, precision ?? 2);
  }
}
function differenceD(subject, clip, fillRule, precision = 2) {
  return booleanOpD(ClipType.Difference, subject, clip, fillRule, precision);
}
function xorD(subject, clip, fillRule, precision = 2) {
  return booleanOpD(ClipType.Xor, subject, clip, fillRule, precision);
}
function booleanOpD(clipType, subject, clip, fillRule, precision = 2) {
  const solution = [];
  const c = new ClipperD(precision);
  c.addSubjectPaths(subject);
  if (clip !== null) {
    c.addClipPaths(clip);
  }
  c.execute(clipType, fillRule, solution);
  return solution;
}
function inflatePathsD(paths, delta, joinType, endType, miterLimit = 2, precision = 2, arcTolerance = 0) {
  InternalClipper.checkPrecision(precision);
  const scale = Math.pow(10, precision);
  const tmp = scalePaths64(paths, scale);
  const co = new ClipperOffset(miterLimit, scale * arcTolerance);
  co.addPaths(tmp, joinType, endType);
  const solution = [];
  co.execute(delta * scale, solution);
  return scalePathsD(solution, 1 / scale);
}
function areaD(path) {
  let a = 0;
  const cnt = path.length;
  if (cnt < 3)
    return 0;
  let prevPt = path[cnt - 1];
  for (const pt of path) {
    a += (prevPt.y + pt.y) * (prevPt.x - pt.x);
    prevPt = pt;
  }
  return a * 0.5;
}
function scalePathD(path, scale) {
  if (InternalClipper.isAlmostZero(scale - 1))
    return path;
  const result = [];
  for (const pt of path) {
    result.push(PointDUtils.scale(pt, scale));
  }
  return result;
}
function scalePathsD(paths, scale) {
  if (InternalClipper.isAlmostZero(scale - 1))
    return paths;
  const result = [];
  for (const path of paths) {
    result.push(scalePathD(path, scale));
  }
  return result;
}
function scalePath64(path, scale) {
  return scalePathDTo64(path, scale);
}
function scalePaths64(paths, scale) {
  const result = [];
  for (const path of paths) {
    result.push(scalePath64(path, scale));
  }
  return result;
}
function getBoundsPathsD(paths) {
  const result = RectDUtils.createInvalid();
  for (const path of paths) {
    for (const pt of path) {
      if (pt.x < result.left)
        result.left = pt.x;
      if (pt.x > result.right)
        result.right = pt.x;
      if (pt.y < result.top)
        result.top = pt.y;
      if (pt.y > result.bottom)
        result.bottom = pt.y;
    }
  }
  return Math.abs(result.left - Number.MAX_VALUE) < InternalClipper.floatingPointTolerance ? { left: 0, top: 0, right: 0, bottom: 0 } : result;
}

// src/features/profile/geometry/engine.ts
var PRECISION = 4;
function isFinitePoint(p) {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}
function polygonArea(poly) {
  if (poly.length < 3) return 0;
  return Math.abs(areaD(poly));
}
function getPolygonsBBox(polys) {
  if (!polys.length || !polys[0]?.length) return { x: 0, y: 0, w: 0, h: 0 };
  const r = getBoundsPathsD(polys);
  return { x: r.left, y: r.top, w: Math.max(0, r.right - r.left), h: Math.max(0, r.bottom - r.top) };
}
function orient2d(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function segmentsProperlyIntersect(a, b, c, d) {
  const o1 = orient2d(a, b, c);
  const o2 = orient2d(a, b, d);
  const o3 = orient2d(c, d, a);
  const o4 = orient2d(c, d, b);
  if (o1 > 1e-6 && o2 < -1e-6 || o1 < -1e-6 && o2 > 1e-6) {
    if (o3 > 1e-6 && o4 < -1e-6 || o3 < -1e-6 && o4 > 1e-6) {
      const denom = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
      if (Math.abs(denom) < 1e-9) return null;
      const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / denom;
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    }
  }
  return null;
}
function findSelfIntersection(poly) {
  const n = poly.length;
  if (n < 4) return null;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = poly[j];
      const d = poly[(j + 1) % n];
      const hit = segmentsProperlyIntersect(a, b, c, d);
      if (hit) return hit;
    }
  }
  return null;
}
function validatePolygon(poly, targetId) {
  if (poly.length < 3 || !poly.every(isFinitePoint)) {
    return { ok: false, code: "INVALID_NUMERIC", targetId, reason: "\u8F2A\u5ED3\u9EDE\u6578\u4E0D\u8DB3\u6216\u5305\u542B\u975E\u6709\u9650\u6578\u503C" };
  }
  const hit = findSelfIntersection(poly);
  if (hit) {
    return {
      ok: false,
      code: "SELF_INTERSECTION",
      targetId,
      conflictPoint: hit,
      reason: `\u5075\u6E2C\u5230\u8F2A\u5ED3\u81EA\u4EA4\u65BC (${hit.x.toFixed(1)}, ${hit.y.toFixed(1)})\uFF0C\u5DF2\u6514\u622A\u4E26\u4FDD\u7559\u4E0A\u4E00\u6709\u6548\u72C0\u614B`
    };
  }
  if (polygonArea(poly) < 1e-4) {
    return { ok: false, code: "EMPTY_GEOMETRY", targetId, reason: "\u8F2A\u5ED3\u9762\u7A4D\u8DA8\u8FD1\u65BC\u96F6" };
  }
  return { ok: true, data: poly };
}
function normalizePolygon(poly) {
  if (poly.length < 3) return poly;
  return areaD(poly) < 0 ? [...poly].reverse() : poly;
}
function normalizeMulti(polys) {
  return polys.map(normalizePolygon);
}
function booleanUnion(a, b) {
  const all = normalizeMulti(b ? [...a, ...b] : a);
  if (!all.length) return [];
  return unionD(all, FillRule.NonZero, PRECISION);
}
function booleanDifference(subject, clip) {
  if (!subject.length) return [];
  if (!clip.length) return normalizeMulti(subject);
  return differenceD(normalizeMulti(subject), normalizeMulti(clip), FillRule.NonZero, PRECISION);
}
function booleanIntersect(subject, clip) {
  if (!subject.length || !clip.length) return [];
  return intersectD(normalizeMulti(subject), normalizeMulti(clip), FillRule.NonZero, PRECISION);
}
function booleanXor(subject, clip) {
  return xorD(normalizeMulti(subject), normalizeMulti(clip), FillRule.NonZero, PRECISION);
}
function offsetPolygons(polys, delta, joinType = "round", miterLimit = 2) {
  if (!polys.length) return [];
  const jt = joinType === "miter" ? JoinType.Miter : joinType === "bevel" ? JoinType.Bevel : JoinType.Round;
  return inflatePathsD(normalizeMulti(polys), delta, jt, EndType.Polygon, miterLimit, PRECISION, 0.25);
}
function extendTopOpening(poly, topY, extra) {
  return poly.map((p) => Math.abs(p.y - topY) <= 0.5 ? { x: p.x, y: p.y - extra } : { ...p });
}
function buildBottomEtchBox(cavity, thickness, topY) {
  const box = getPolygonsBBox([cavity]);
  const bottomY = box.y + box.h;
  const cutTop = Math.max(topY + 1, bottomY - thickness * 1.45);
  return [
    { x: box.x + thickness * 0.95, y: cutTop },
    { x: box.x + box.w - thickness * 0.95, y: cutTop },
    { x: box.x + box.w - thickness * 0.95, y: bottomY + 2 },
    { x: box.x + thickness * 0.95, y: bottomY + 2 }
  ];
}
function buildConformalFilm(cavity, thickness, options = {}) {
  const valid = validatePolygon(cavity, options.targetId);
  if (!valid.ok) return valid;
  if (!Number.isFinite(thickness) || thickness < 0) {
    return { ok: false, code: "INVALID_NUMERIC", targetId: options.targetId, reason: "\u819C\u539A\u5FC5\u9808\u70BA\u975E\u8CA0\u6709\u9650\u6578\u503C" };
  }
  if (thickness === 0) {
    return {
      ok: true,
      data: { outerCavity: cavity, innerCavity: cavity, filmPolygons: [], remainingRegions: [] }
    };
  }
  const bbox = getPolygonsBBox([cavity]);
  const openTop = options.openTop !== false;
  const working = openTop ? extendTopOpening(cavity, bbox.y, thickness * 2.2) : cavity;
  const shrunk = offsetPolygons([working], -thickness, options.joinType ?? "round", options.miterLimit ?? 2);
  const clipRect = [
    { x: bbox.x - 10, y: bbox.y },
    { x: bbox.x + bbox.w + 10, y: bbox.y },
    { x: bbox.x + bbox.w + 10, y: bbox.y + bbox.h + 10 },
    { x: bbox.x - 10, y: bbox.y + bbox.h + 10 }
  ];
  const innerList = openTop ? booleanIntersect(shrunk, [clipRect]) : shrunk;
  const positiveInner = innerList.filter((p) => polygonArea(p) > 0.5);
  if (positiveInner.length === 0) {
    return {
      ok: false,
      code: "FILM_PINCH_OFF",
      targetId: options.targetId,
      maxValidThickness: Number(Math.max(0, bbox.w * 0.45).toFixed(2)),
      reason: `\u819C\u539A ${thickness} \u8D85\u904E\u7A7A\u8154\u6700\u5C0F\u534A\u5BEC\uFF0C\u5C07\u5C0E\u81F4\u7A84\u9838\u5C01\u53E3\u6216\u8CA0\u5BEC\u5EA6`
    };
  }
  if (positiveInner.length > 1) {
    return {
      ok: false,
      code: "CAVITY_SPLIT",
      targetId: options.targetId,
      maxValidThickness: Number(Math.max(0, thickness * 0.8).toFixed(2)),
      reason: `\u5167\u7E2E\u819C\u539A ${thickness} \u5C0E\u81F4\u5167\u90E8\u7A7A\u8154\u5206\u88C2\u70BA ${positiveInner.length} \u500B\u5B64\u7ACB\u5340\u57DF`
    };
  }
  const innerCavity = positiveInner[0];
  let filmPolygons = booleanDifference([cavity], [innerCavity]);
  const remainingRegions = ["left", "right", "bottom"];
  if (options.removeBottom) {
    const etchBox = buildBottomEtchBox(cavity, thickness, bbox.y);
    filmPolygons = booleanDifference(filmPolygons, [etchBox]);
    remainingRegions.splice(remainingRegions.indexOf("bottom"), 1);
  }
  return {
    ok: true,
    data: { outerCavity: cavity, innerCavity, filmPolygons, remainingRegions }
  };
}

// src/features/profile/geometry/primitives.ts
function rectPolygon(x, y, w, h) {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
  ];
}
function sampleQuad(p0, p1, p2, steps) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
    });
  }
  return pts;
}
function buildTrenchPolygon(spec, arcSteps = 8) {
  const { x, y, w, h, taper, radius, stepped } = spec;
  if (![x, y, w, h, taper, radius].every(Number.isFinite) || w <= 0 || h <= 0) {
    return { ok: false, code: "INVALID_NUMERIC", reason: "\u6E9D\u69FD\u5C3A\u5BF8\u5FC5\u9808\u70BA\u6B63\u6709\u9650\u6578\u503C" };
  }
  if (taper * 2 >= w - 1) {
    return { ok: false, code: "NEGATIVE_WIDTH", reason: "\u659C\u58C1\u5167\u7E2E\u904E\u5927\u5C0E\u81F4\u6E9D\u69FD\u5E95\u90E8\u5BEC\u5EA6\u70BA\u8CA0" };
  }
  if (stepped && stepped.inset > 0 && stepped.depthRatio > 0.1 && stepped.depthRatio < 0.9) {
    const stepY = y + h * stepped.depthRatio;
    const xL1 = x + taper * stepped.depthRatio;
    const xR1 = x + w - taper * stepped.depthRatio;
    const xL2 = xL1 + stepped.inset;
    const xR2 = xR1 - stepped.inset;
    if (xR2 - xL2 <= 2) {
      return { ok: false, code: "NEGATIVE_WIDTH", reason: "\u968E\u68AF\u5167\u7E2E\u5C0E\u81F4\u4E0B\u6BB5\u6E9D\u69FD\u5BEC\u5EA6\u4E0D\u8DB3" };
    }
    return {
      ok: true,
      data: [
        { x, y },
        { x: x + w, y },
        { x: xR1, y: stepY },
        { x: xR2, y: stepY },
        { x: xR2, y: y + h },
        { x: xL2, y: y + h },
        { x: xL2, y: stepY },
        { x: xL1, y: stepY }
      ]
    };
  }
  const xLTop = x;
  const xRTop = x + w;
  const xLBot = x + taper;
  const xRBot = x + w - taper;
  const yBot = y + h;
  const botW = xRBot - xLBot;
  const cr = Math.max(0, Math.min(radius, botW * 0.48, h * 0.45));
  if (cr <= 0.5) {
    return {
      ok: true,
      data: [
        { x: xLTop, y },
        { x: xRTop, y },
        { x: xRBot, y: yBot },
        { x: xLBot, y: yBot }
      ]
    };
  }
  const pts = [
    { x: xLTop, y },
    { x: xRTop, y },
    { x: xRBot, y: yBot - cr },
    ...sampleQuad({ x: xRBot, y: yBot - cr }, { x: xRBot, y: yBot }, { x: xRBot - cr, y: yBot }, arcSteps),
    { x: xLBot + cr, y: yBot },
    ...sampleQuad({ x: xLBot + cr, y: yBot }, { x: xLBot, y: yBot }, { x: xLBot, y: yBot - cr }, arcSteps)
  ];
  return { ok: true, data: pts };
}
function solveBranchGeometry(spec, dragTarget) {
  if (![spec.originX, spec.originY, spec.angleDeg, spec.length, spec.entryW, spec.tipW].every(Number.isFinite)) {
    return { ok: false, code: "INVALID_NUMERIC", reason: "Branch \u53C3\u6578\u5305\u542B\u975E\u6709\u9650\u6578\u503C" };
  }
  if (spec.entryW <= 0 || spec.tipW <= 0 || spec.length <= 0) {
    return { ok: false, code: "NEGATIVE_WIDTH", reason: "Branch \u5BEC\u5EA6\u8207\u9577\u5EA6\u5FC5\u9808\u5927\u65BC 0" };
  }
  const rad = spec.angleDeg * Math.PI / 180;
  if (!dragTarget) {
    return {
      ok: true,
      data: {
        angleDeg: spec.angleDeg,
        length: spec.length,
        tipX: spec.originX + Math.cos(rad) * spec.length,
        tipY: spec.originY + Math.sin(rad) * spec.length
      }
    };
  }
  const dx = dragTarget.x - spec.originX;
  const dy = dragTarget.y - spec.originY;
  const mode = spec.lockMode;
  if (mode === "free") {
    const len = Math.max(8, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    return { ok: true, data: { angleDeg: ang, length: len, tipX: spec.originX + dx, tipY: spec.originY + dy } };
  }
  if (mode === "fixed_length") {
    const angRad = Math.atan2(dy, dx);
    const ang = angRad * 180 / Math.PI;
    return {
      ok: true,
      data: {
        angleDeg: ang,
        length: spec.length,
        tipX: spec.originX + Math.cos(angRad) * spec.length,
        tipY: spec.originY + Math.sin(angRad) * spec.length
      }
    };
  }
  if (mode === "fixed_tip_depth") {
    const targetDy = Math.sin(rad) * spec.length;
    const newAngleRad2 = Math.atan2(dy, dx);
    if (Math.abs(targetDy) > 1e-3 && Math.abs(Math.sin(newAngleRad2)) < 0.08) {
      return {
        ok: false,
        code: "BRANCH_NO_SOLUTION",
        reason: "\u56FA\u5B9A\u672B\u7AEF\u6DF1\u5EA6\u975E\u96F6\u6642\uFF0C\u7121\u6CD5\u5C07 Branch \u8ABF\u6574\u70BA\u63A5\u8FD1\u6C34\u5E73\u65B9\u5411\uFF08\u7121\u89E3\uFF09\uFF0C\u5DF2\u4FDD\u7559\u4E0A\u4E00\u6709\u6548\u503C"
      };
    }
    const newLen2 = Math.abs(targetDy) < 1e-3 ? Math.max(8, Math.hypot(dx, dy)) : targetDy / Math.sin(newAngleRad2);
    if (newLen2 <= 4 || newLen2 > 2e3) {
      return {
        ok: false,
        code: "BRANCH_NO_SOLUTION",
        reason: "\u56FA\u5B9A\u672B\u7AEF\u6DF1\u5EA6\u4E0B\u8A72\u89D2\u5EA6\u5C0E\u81F4\u5206\u652F\u9577\u5EA6\u8D85\u51FA\u6709\u6548\u7BC4\u570D\uFF0C\u5DF2\u4FDD\u7559\u4E0A\u4E00\u6709\u6548\u503C"
      };
    }
    return {
      ok: true,
      data: {
        angleDeg: newAngleRad2 * 180 / Math.PI,
        length: newLen2,
        tipX: spec.originX + Math.cos(newAngleRad2) * newLen2,
        tipY: spec.originY + targetDy
      }
    };
  }
  const targetDx = Math.cos(rad) * spec.length;
  const newAngleRad = Math.atan2(dy, dx);
  if (Math.abs(targetDx) > 1e-3 && Math.abs(Math.cos(newAngleRad)) < 0.08) {
    return {
      ok: false,
      code: "BRANCH_NO_SOLUTION",
      reason: "\u56FA\u5B9A\u6C34\u5E73\u5EF6\u4F38\u975E\u96F6\u6642\uFF0C\u7121\u6CD5\u5C07 Branch \u8ABF\u6574\u70BA\u63A5\u8FD1\u5782\u76F4\u65B9\u5411\uFF08\u7121\u89E3\uFF09\uFF0C\u5DF2\u4FDD\u7559\u4E0A\u4E00\u6709\u6548\u503C"
    };
  }
  const newLen = Math.abs(targetDx) < 1e-3 ? Math.max(8, Math.hypot(dx, dy)) : targetDx / Math.cos(newAngleRad);
  if (newLen <= 4 || newLen > 2e3) {
    return { ok: false, code: "BRANCH_NO_SOLUTION", reason: "\u56FA\u5B9A\u6C34\u5E73\u5EF6\u4F38\u4E0B\u8A72\u89D2\u5EA6\u8D85\u51FA\u6709\u6548\u7BC4\u570D" };
  }
  return {
    ok: true,
    data: {
      angleDeg: newAngleRad * 180 / Math.PI,
      length: newLen,
      tipX: spec.originX + targetDx,
      tipY: spec.originY + Math.sin(newAngleRad) * newLen
    }
  };
}
function buildBranchPolygon(spec) {
  const solved = solveBranchGeometry(spec);
  if (!solved.ok) return solved;
  const rad = solved.data.angleDeg * Math.PI / 180;
  const nx = -Math.sin(rad);
  const ny = Math.cos(rad);
  const { originX: ox, originY: oy, entryW, tipW } = spec;
  const { tipX: tx, tipY: ty } = solved.data;
  const p0 = { x: ox + nx * (entryW / 2), y: oy + ny * (entryW / 2) };
  const p1 = { x: tx + nx * (tipW / 2), y: ty + ny * (tipW / 2) };
  const p2 = { x: tx - nx * (tipW / 2), y: ty - ny * (tipW / 2) };
  const p3 = { x: ox - nx * (entryW / 2), y: oy - ny * (entryW / 2) };
  return { ok: true, data: [p0, p1, p2, p3] };
}
function sampleCubic(p0, p1, p2, p3, steps = 10) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt ** 3 * p0.x + 3 * mt ** 2 * t * p1.x + 3 * mt * t ** 2 * p2.x + t ** 3 * p3.x,
      y: mt ** 3 * p0.y + 3 * mt ** 2 * t * p1.y + 3 * mt * t ** 2 * p2.y + t ** 3 * p3.y
    });
  }
  return pts;
}
function discretizeBezierPath(anchors, closed, steps = 10) {
  if (!anchors.length) return [];
  const pts = [{ x: anchors[0].x, y: anchors[0].y }];
  const count = closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < count; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    if (a.outHandle || b.inHandle) {
      const c1 = a.outHandle ?? { x: a.x, y: a.y };
      const c2 = b.inHandle ?? { x: b.x, y: b.y };
      pts.push(...sampleCubic(a, c1, c2, b, steps));
    } else {
      pts.push({ x: b.x, y: b.y });
    }
  }
  return pts;
}

// src/features/profile/commands/operations.ts
var seq = 1;
var replay;
function withReplayIds(seed, run) {
  const previous = replay;
  replay = { seed, index: 1 };
  try {
    return run();
  } finally {
    replay = previous;
  }
}
function nextUid(prefix) {
  if (replay) return `${prefix}_${replay.seed}_${replay.index++}`;
  return `${prefix}_${Date.now().toString(36).slice(-4)}_${seq++}`;
}
function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}
function getActiveArtboard(doc, artboardId) {
  const id = artboardId ?? doc.activeArtboardId;
  return doc.artboards.find((a) => a.id === id) ?? doc.artboards[0];
}
function getNodeBounds(n) {
  if (n.type === "dimension") {
    const xs = [n.x1, n.x2];
    const ys = [n.y1, n.y2];
    if (n.labelX !== void 0) xs.push(n.labelX - 36, n.labelX + 36);
    if (n.labelY !== void 0) ys.push(n.labelY - 10, n.labelY + 10);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys) - 8;
    return {
      x: minX,
      y: minY,
      w: Math.max(10, Math.max(...xs) - minX),
      h: Math.max(16, Math.max(...ys) - minY + 8)
    };
  }
  if (n.type === "breakLine" || n.type === "sectionLine") {
    return {
      x: Math.min(n.x1, n.x2),
      y: Math.min(n.y1, n.y2) - 8,
      w: Math.max(10, Math.abs(n.x2 - n.x1)),
      h: Math.max(16, Math.abs(n.y2 - n.y1) + 16)
    };
  }
  if (n.type === "insetZoom") {
    const x1 = Math.min(n.x, n.viewX);
    const y1 = Math.min(n.y, n.viewY);
    const x2 = Math.max(n.x + n.w, n.viewX + n.viewW);
    const y2 = Math.max(n.y + n.h, n.viewY + n.viewH);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  if (n.type === "callout") {
    const x1 = Math.min(n.x, n.tx);
    const y1 = Math.min(n.y, n.ty - 12);
    const x2 = Math.max(n.x, n.tx + Math.max(82, n.text.length * 6.8 + 14));
    const y2 = Math.max(n.y, n.ty + 12);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  if (n.type === "branch") {
    const poly = buildBranchPolygon(n);
    if (poly.ok && poly.data.length) {
      const xs = poly.data.map((p) => p.x);
      const ys = poly.data.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    return { x: n.originX - 20, y: n.originY - 20, w: 40, h: 40 };
  }
  if (n.type === "path") {
    if (!n.anchors.length) return { x: 0, y: 0, w: 0, h: 0 };
    const xs = n.anchors.map((a) => a.x);
    const ys = n.anchors.map((a) => a.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(4, Math.max(...xs) - Math.min(...xs)), h: Math.max(4, Math.max(...ys) - Math.min(...ys)) };
  }
  if (n.type === "group") return { x: 0, y: 0, w: 0, h: 0 };
  return { x: n.x, y: n.y, w: n.w, h: n.h };
}
function validateNodeGeometry(node) {
  if (node.type === "trench") {
    const poly = buildTrenchPolygon(node);
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id };
    if (node.oxideThick > 0) {
      const film = buildConformalFilm(poly.data, node.oxideThick, {
        openTop: true,
        removeBottom: node.bottomEtch,
        targetId: node.id
      });
      if (!film.ok) {
        return {
          ok: false,
          code: film.code,
          reason: film.reason,
          targetId: node.id,
          maxValidThickness: film.maxValidThickness
        };
      }
    }
  }
  if (node.type === "branch") {
    const poly = buildBranchPolygon(node);
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id };
  }
  return { ok: true };
}
function shiftNode(node, dx, dy) {
  const c = deepClone(node);
  if (c.type === "dimension") {
    c.x1 += dx;
    c.x2 += dx;
    c.y1 += dy;
    c.y2 += dy;
    if (c.labelX !== void 0) c.labelX += dx;
    if (c.labelY !== void 0) c.labelY += dy;
  } else if (c.type === "breakLine" || c.type === "sectionLine") {
    c.x1 += dx;
    c.x2 += dx;
    c.y1 += dy;
    c.y2 += dy;
  } else if (c.type === "insetZoom") {
    c.x += dx;
    c.y += dy;
    c.viewX += dx;
    c.viewY += dy;
  } else if (c.type === "callout") {
    c.x += dx;
    c.tx += dx;
    c.y += dy;
    c.ty += dy;
  } else if (c.type === "branch") {
    c.originX += dx;
    c.originY += dy;
  } else if (c.type === "path") {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: a.x + dx,
      y: a.y + dy,
      inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : a.inHandle,
      outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : a.outHandle
    }));
  } else if (c.type !== "group") {
    c.x += dx;
    c.y += dy;
  }
  return c;
}
function mirrorNodeX(node, axisX) {
  const c = deepClone(node);
  const mx = (v) => 2 * axisX - v;
  if (c.type === "dimension") {
    c.x1 = mx(c.x1);
    c.x2 = mx(c.x2);
    if (c.labelX !== void 0) c.labelX = mx(c.labelX);
    if (c.location === "left_sidewall") c.location = "right_sidewall";
    else if (c.location === "right_sidewall") c.location = "left_sidewall";
    else if (c.location === "left") c.location = "right";
    else if (c.location === "right") c.location = "left";
  } else if (c.type === "breakLine" || c.type === "sectionLine") {
    c.x1 = mx(c.x1);
    c.x2 = mx(c.x2);
  } else if (c.type === "insetZoom") {
    c.x = mx(c.x + c.w);
    c.viewX = mx(c.viewX + c.viewW);
  } else if (c.type === "callout") {
    c.x = mx(c.x);
    c.tx = mx(c.tx);
  } else if (c.type === "branch") {
    c.originX = mx(c.originX);
    c.angleDeg = 180 - c.angleDeg;
  } else if (c.type === "path") {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: mx(a.x),
      inHandle: a.inHandle ? { x: mx(a.inHandle.x), y: a.inHandle.y } : a.inHandle,
      outHandle: a.outHandle ? { x: mx(a.outHandle.x), y: a.outHandle.y } : a.outHandle
    }));
  } else if (c.type !== "group") {
    c.x = mx(c.x + c.w);
  }
  return c;
}
function convertNodeToPath(node) {
  let pts = [];
  let mat = "n_drift";
  if (node.type === "trench") {
    const res = buildTrenchPolygon(node, 4);
    if (!res.ok) return null;
    pts = res.data;
    mat = node.oxideThick > 0 ? node.oxideMat : node.fillMat;
  } else if (node.type === "branch") {
    const res = buildBranchPolygon(node);
    if (!res.ok) return null;
    pts = res.data;
    mat = node.fillMat;
  } else if (node.type === "layer" || node.type === "implant") {
    pts = rectPolygon(node.x, node.y, node.w, node.h);
    mat = node.mat;
  } else {
    return null;
  }
  return {
    id: node.id,
    type: "path",
    name: `${node.name} (Path)`,
    parentId: node.parentId,
    visible: node.visible,
    locked: node.locked,
    roleTag: node.roleTag,
    provenance: { source: "user_specified", note: `\u7531 ${node.type} \u8F49\u70BA\u81EA\u7531\u8DEF\u5F91` },
    anchors: pts.map((p) => ({ x: p.x, y: p.y })),
    closed: true,
    mat,
    convertedFrom: { type: node.type, params: deepClone(node) }
  };
}
function nodeToPolygon(node) {
  if (node.type === "layer" || node.type === "implant") return rectPolygon(node.x, node.y, node.w, node.h);
  if (node.type === "trench") {
    const r = buildTrenchPolygon(node, 6);
    return r.ok ? r.data : null;
  }
  if (node.type === "branch") {
    const r = buildBranchPolygon(node);
    return r.ok ? r.data : null;
  }
  if (node.type === "path" && node.closed && node.anchors.length >= 3) {
    return discretizeBezierPath(node.anchors, true, 8);
  }
  return null;
}
function getNodeMaterial(node) {
  if ("mat" in node) return node.mat;
  if ("fillMat" in node) return node.fillMat;
  return "oxide";
}
function applyBooleanOp(doc, ids, op, provenance) {
  const ab = getActiveArtboard(doc);
  const nodes = ids.map((id) => doc.nodes[id]).filter((n) => Boolean(n && !n.locked));
  if (nodes.length < 2) {
    return { ok: false, code: "INVALID_COMMAND", reason: "Pathfinder \u5E03\u6797\u904B\u7B97\u81F3\u5C11\u9700\u8981\u9078\u53D6 2 \u500B\u672A\u9396\u5B9A\u5F62\u72C0" };
  }
  const polys = [];
  for (const n of nodes) {
    const p = nodeToPolygon(n);
    if (!p) return { ok: false, code: "INVALID_COMMAND", reason: `\u7BC0\u9EDE\u300C${n.name}\u300D\u7121\u6CD5\u8F49\u70BA\u5C01\u9589\u591A\u908A\u5F62\u9032\u884C\u5E03\u6797\u904B\u7B97` };
    polys.push(p);
  }
  let result = [];
  if (op === "union") result = booleanUnion(polys);
  else if (op === "subtract") result = booleanDifference([polys[0]], polys.slice(1));
  else if (op === "intersect") {
    result = [polys[0]];
    for (let i = 1; i < polys.length; i++) result = booleanIntersect(result, [polys[i]]);
  } else {
    result = [polys[0]];
    for (let i = 1; i < polys.length; i++) result = booleanXor(result, [polys[i]]);
  }
  if (!result.length) return { ok: false, code: "EMPTY_GEOMETRY", reason: "\u5E03\u6797\u904B\u7B97\u7D50\u679C\u70BA\u7A7A\u96C6\u5408\uFF0C\u5DF2\u4FDD\u7559\u539F\u672C\u5716\u5F62" };
  const baseMat = getNodeMaterial(nodes[0]);
  const opLabel = { union: "Union", subtract: "Subtract", intersect: "Intersect", exclude: "Exclude" };
  const createdIds = [];
  for (let i = 0; i < result.length; i++) {
    const pid = nextUid("bool");
    doc.nodes[pid] = {
      id: pid,
      type: "path",
      name: `${nodes[0].name} [${opLabel[op]}${result.length > 1 ? ` #${i + 1}` : ""}]`,
      anchors: result[i].map((pt) => ({ x: Number(pt.x.toFixed(2)), y: Number(pt.y.toFixed(2)) })),
      closed: true,
      mat: baseMat,
      visible: true,
      locked: false,
      roleTag: opLabel[op],
      provenance: { source: provenance, note: `Pathfinder ${opLabel[op]} (${nodes.length} shapes)` }
    };
    ab.nodeIds.push(pid);
    createdIds.push(pid);
  }
  for (const n of nodes) {
    if (n.parentId && doc.nodes[n.parentId]?.type === "group") {
      const g = doc.nodes[n.parentId];
      g.childIds = g.childIds.filter((c) => c !== n.id);
    }
    delete doc.nodes[n.id];
    ab.nodeIds = ab.nodeIds.filter((x) => x !== n.id);
  }
  return { ok: true, createdIds, affectedIds: ids };
}
function applyZOrder(ab, ids, direction) {
  const idSet = new Set(ids);
  const arr = [...ab.nodeIds];
  if (direction === "top") {
    ab.nodeIds = [...arr.filter((x) => !idSet.has(x)), ...arr.filter((x) => idSet.has(x))];
  } else if (direction === "bottom") {
    ab.nodeIds = [...arr.filter((x) => idSet.has(x)), ...arr.filter((x) => !idSet.has(x))];
  } else if (direction === "up") {
    for (let i = arr.length - 2; i >= 0; i--) {
      if (idSet.has(arr[i]) && !idSet.has(arr[i + 1])) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
    }
    ab.nodeIds = arr;
  } else {
    for (let i = 1; i < arr.length; i++) {
      if (idSet.has(arr[i]) && !idSet.has(arr[i - 1])) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
    }
    ab.nodeIds = arr;
  }
  return { ok: true, affectedIds: ids };
}
function applyAlignment(doc, ids, mode) {
  const nodes = ids.map((id) => doc.nodes[id]).filter((n) => Boolean(n && !n.locked && n.type !== "group"));
  if (nodes.length < 2) return { ok: true, affectedIds: [] };
  const boxes = nodes.map((n) => ({ n, b: getNodeBounds(n) }));
  if (mode === "left") {
    const minX = Math.min(...boxes.map((x) => x.b.x));
    boxes.forEach(({ n, b }) => {
      doc.nodes[n.id] = shiftNode(n, minX - b.x, 0);
    });
  } else if (mode === "centerX") {
    const avg = boxes.reduce((s, x) => s + x.b.x + x.b.w / 2, 0) / boxes.length;
    boxes.forEach(({ n, b }) => {
      doc.nodes[n.id] = shiftNode(n, Math.round(avg - (b.x + b.w / 2)), 0);
    });
  } else if (mode === "top") {
    const minY = Math.min(...boxes.map((x) => x.b.y));
    boxes.forEach(({ n, b }) => {
      doc.nodes[n.id] = shiftNode(n, 0, minY - b.y);
    });
  } else if (mode === "distributeH" && boxes.length >= 3) {
    const sorted = [...boxes].sort((a, b) => a.b.x - b.b.x);
    const first = sorted[0].b.x;
    const step = (sorted[sorted.length - 1].b.x - first) / (sorted.length - 1);
    sorted.forEach(({ n, b }, i) => {
      doc.nodes[n.id] = shiftNode(n, Math.round(first + i * step - b.x), 0);
    });
  }
  return { ok: true, affectedIds: nodes.map((n) => n.id) };
}
function applyAutoTidy(doc, artboardId) {
  const ab = getActiveArtboard(doc, artboardId);
  const callouts = ab.nodeIds.map((id) => doc.nodes[id]).filter((n) => Boolean(n && n.type === "callout" && n.visible && !n.locked)).sort((a, b) => a.ty - b.ty);
  const affected = [];
  for (let i = 0; i < callouts.length; i++) {
    const c = callouts[i];
    const nextTx = Math.round(c.tx / 2) * 2;
    let nextTy = Math.round(c.ty / 2) * 2;
    if (i > 0 && Math.abs(nextTx - callouts[i - 1].tx) < 110 && nextTy - callouts[i - 1].ty < 28) {
      nextTy = callouts[i - 1].ty + 28;
    }
    const clampedTx = Math.min(nextTx, Math.max(80, ab.width - 210));
    const clampedTy = Math.max(36, Math.min(ab.height - 24, nextTy));
    if (clampedTx !== c.tx || clampedTy !== c.ty) {
      c.tx = clampedTx;
      c.ty = clampedTy;
      affected.push(c.id);
    }
  }
  for (const id of ab.nodeIds) {
    const n = doc.nodes[id];
    if (n && !n.locked && n.type === "dimension") {
      n.x1 = Math.round(n.x1);
      n.y1 = Math.round(n.y1);
      n.x2 = Math.round(n.x2);
      n.y2 = Math.round(n.y2);
      affected.push(n.id);
    }
  }
  return { ok: true, affectedIds: affected };
}
function isDescendantOf(doc, candidateId, ancestorId) {
  let cur = doc.nodes[candidateId]?.parentId;
  const seen = /* @__PURE__ */ new Set();
  while (cur) {
    if (cur === ancestorId || seen.has(cur)) return true;
    seen.add(cur);
    cur = doc.nodes[cur]?.parentId;
  }
  return false;
}

// src/features/profile/commands/reference.ts
var invalid = (reason) => ({ ok: false, code: "INVALID_NUMERIC", reason });
function rescale(ab, cmd) {
  const r = ab.referenceImage;
  if (cmd.points && r) {
    const c = calibrate(r, deepClone(cmd.points), Number(cmd.length), cmd.unit, crypto.randomUUID());
    if (!c) return invalid("\u8ACB\u6838\u5C0D\u5F71\u50CF\u7B49\u6BD4\u3001\u5169\u500B\u5716\u5167\u7AEF\u9EDE\u8207\u6B63\u6578\u9577\u5EA6");
    ab.calibration = c;
    ab.scaleMode = cmd.scaleMode;
  } else {
    if (r?.imageId || !Number.isFinite(cmd.pxPerUm) || cmd.pxPerUm <= 0) return invalid("\u8ACB\u4F7F\u7528\u5169\u9EDE\u6BD4\u4F8B\u6821\u6B63");
    ab.calibration = { pxPerUm: cmd.pxPerUm, unit: cmd.unit };
    ab.scaleMode = cmd.scaleMode;
  }
}
function applyReference(doc, cmd) {
  const ab = getActiveArtboard(doc, "artboardId" in cmd ? cmd.artboardId : void 0);
  const r = ab.referenceImage;
  if (cmd.type === "artboard.set_reference") {
    ab.referenceImage = cmd.reference ? deepClone(cmd.reference) : null;
    if (ab.referenceImage?.pixelWidth && ab.referenceImage.pixelHeight) ab.referenceImage.imageId = crypto.randomUUID();
    delete ab.calibration;
    if (ab.scaleMode === "calibrated") ab.scaleMode = "schematic";
  } else if (cmd.type === "artboard.update_reference") {
    if (!r || Object.keys(cmd.patch).some((k) => !["x", "y", "w", "h", "rotation", "visible", "locked", "opacity", "distorted"].includes(k))) {
      return invalid("\u8ACB\u91CD\u65B0\u8F09\u5165\u5E95\u5716");
    }
    const updated = { ...r, ...cmd.patch };
    if (![updated.x, updated.y, updated.w, updated.h, updated.rotation].every(Number.isFinite) || updated.w <= 0 || updated.h <= 0) return invalid("\u7121\u6548\u5E95\u5716\u4F4D\u7F6E\u6216\u5C3A\u5BF8");
    ab.referenceImage = updated;
    if (ab.calibration?.sourcePxPerUm) {
      const t = transform(updated);
      ab.calibration.pxPerUm = ab.calibration.sourcePxPerUm * t.scale;
      if (!t.reliable) ab.scaleMode = "schematic";
    }
  } else if (cmd.type === "artboard.calibrate_scale") {
    const err = rescale(ab, cmd);
    if (err) return err;
  } else return;
  return { ok: true, affectedIds: [ab.id] };
}

// src/features/profile/commands/cloneHelper.ts
function expandWithGroupDescendants(doc, ids) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  const visit = (id) => {
    if (seen.has(id)) return;
    const node = doc.nodes[id];
    if (!node) return;
    seen.add(id);
    result.push(node);
    if (node.type === "group") {
      for (const cid of node.childIds) visit(cid);
    }
  };
  for (const id of ids) visit(id);
  return result;
}
function cloneSubgraph(sourceNodes, sourceBindings, transform2 = (n) => deepClone(n), overrideProvenance) {
  const idMap = /* @__PURE__ */ new Map();
  for (const orig of sourceNodes) {
    idMap.set(orig.id, nextUid(orig.type.slice(0, 2)));
  }
  const nodes = [];
  for (const orig of sourceNodes) {
    const copy = transform2(orig);
    copy.id = idMap.get(orig.id);
    copy.parentId = orig.parentId && idMap.has(orig.parentId) ? idMap.get(orig.parentId) : null;
    if (copy.type === "group") {
      copy.childIds = copy.childIds.map((cid) => idMap.get(cid)).filter((cid) => Boolean(cid));
    }
    if (copy.type === "branch") {
      copy.attachTrenchId = copy.attachTrenchId && idMap.has(copy.attachTrenchId) ? idMap.get(copy.attachTrenchId) : null;
    }
    if (copy.type === "callout") {
      copy.targetNodeId = copy.targetNodeId && idMap.has(copy.targetNodeId) ? idMap.get(copy.targetNodeId) : void 0;
    }
    if (copy.type === "dimension") {
      const hadPrimary = Boolean(copy.targetNodeId);
      const hadSecondary = Boolean(copy.secondaryTargetNodeId);
      const mappedPrimary = copy.targetNodeId && idMap.has(copy.targetNodeId) ? idMap.get(copy.targetNodeId) : void 0;
      const mappedSecondary = copy.secondaryTargetNodeId && idMap.has(copy.secondaryTargetNodeId) ? idMap.get(copy.secondaryTargetNodeId) : void 0;
      copy.targetNodeId = mappedPrimary;
      copy.secondaryTargetNodeId = mappedSecondary;
      if (hadPrimary && !mappedPrimary || hadSecondary && !mappedSecondary) {
        copy.status = "detached";
        copy.statusReason = "\u8907\u88FD\u672A\u542B\u539F\u76EE\u6A19\u7D50\u69CB\uFF0C\u5DF2\u89E3\u9664\u95DC\u806F";
        copy.autoKey = void 0;
        if (!copy.manualLabelText) {
          const base = copy.displayName || copy.name || "\u6A19\u7DDA";
          copy.label = copy.dimNumber ? `[${copy.dimNumber}] [\u5DF2\u5931\u806F] ${base}` : `[\u5DF2\u5931\u806F] ${base}`;
        }
      } else if (mappedPrimary && copy.featureKind) {
        copy.autoKey = `${mappedPrimary}:${mappedSecondary ?? ""}:${copy.featureKind}:${copy.location ?? "center"}`;
      }
    }
    if (copy.moduleRef) {
      copy.moduleRef = { ...deepClone(copy.moduleRef), instanceId: nextUid("minst") };
    }
    if (overrideProvenance) {
      copy.provenance = { ...overrideProvenance };
    }
    nodes.push(copy);
  }
  const bindings = [];
  for (const b of sourceBindings) {
    const newSrc = idMap.get(b.sourceId);
    const newTgt = idMap.get(b.targetId);
    if (newSrc && newTgt) {
      bindings.push({
        ...deepClone(b),
        id: nextUid("bind"),
        sourceId: newSrc,
        targetId: newTgt
      });
    }
  }
  return { nodes, bindings, idMap };
}
function extractInternalBindings(bindings, nodeIds) {
  return bindings.filter((b) => nodeIds.has(b.sourceId) && nodeIds.has(b.targetId)).map((b) => deepClone(b));
}

// src/features/profile/annotations/dimensionGeometry.ts
function computeFeatureEndpoints(node, featureKind, location, secondary) {
  if (featureKind === "layer_thickness" && node.type === "layer") {
    const x = location === "left" ? node.x - 18 : node.x + node.w + 18;
    const midY = node.y + node.h / 2;
    return {
      x1: x,
      y1: node.y,
      x2: x,
      y2: node.y + node.h,
      defaultLabelX: location === "left" ? x - 52 : x + 56,
      defaultLabelY: midY
    };
  }
  if (node.type === "trench") {
    return computeTrenchFeatureEndpoints(node, featureKind, location, secondary);
  }
  if (node.type === "implant") {
    if (featureKind === "implant_depth") {
      const x = location === "left" ? node.x - 16 : node.x + node.w + 16;
      return {
        x1: x,
        y1: node.y,
        x2: x,
        y2: node.y + node.h,
        defaultLabelX: location === "left" ? x - 50 : x + 52,
        defaultLabelY: node.y + node.h / 2
      };
    }
    if (featureKind === "implant_width") {
      const y = node.y + node.h + 16;
      return {
        x1: node.x,
        y1: y,
        x2: node.x + node.w,
        y2: y,
        defaultLabelX: node.x + node.w / 2,
        defaultLabelY: y + 16
      };
    }
  }
  if (node.type === "branch") {
    return computeBranchFeatureEndpoints(node, featureKind);
  }
  if ((featureKind === "pitch" || featureKind === "spacing") && secondary) {
    return computePairwiseEndpoints(node, secondary, featureKind);
  }
  return null;
}
function computeTrenchFeatureEndpoints(t, kind, loc, secondary) {
  if (kind === "trench_depth") {
    const x = loc === "left" ? t.x - 20 : t.x + t.w + 20;
    return {
      x1: x,
      y1: t.y,
      x2: x,
      y2: t.y + t.h,
      defaultLabelX: loc === "left" ? x - 54 : x + 54,
      defaultLabelY: t.y + t.h / 2
    };
  }
  if (kind === "trench_top_width") {
    const y = t.y - 18;
    return {
      x1: t.x,
      y1: y,
      x2: t.x + t.w,
      y2: y,
      defaultLabelX: t.x + t.w / 2,
      defaultLabelY: y - 15
    };
  }
  if (kind === "trench_bottom_width") {
    const bw = Math.max(8, t.w - 2 * t.taper);
    const x1 = t.x + (t.w - bw) / 2;
    const y = t.y + t.h + 18;
    return {
      x1,
      y1: y,
      x2: x1 + bw,
      y2: y,
      defaultLabelX: t.x + t.w / 2,
      defaultLabelY: y + 16
    };
  }
  if (kind === "trench_radius") {
    const r = Math.max(4, t.radius);
    const cx = t.x + t.taper + r;
    const cy = t.y + t.h - r;
    return {
      x1: cx,
      y1: cy,
      x2: cx - r * 0.707,
      y2: cy + r * 0.707,
      defaultLabelX: t.x - 42,
      defaultLabelY: t.y + t.h + 14
    };
  }
  if (kind === "trench_taper_angle") {
    const x1 = t.x + t.w;
    const y1 = t.y + t.h * 0.28;
    const x2 = t.x + t.w - t.taper * 0.65;
    const y2 = t.y + t.h * 0.65;
    return {
      x1,
      y1,
      x2,
      y2,
      defaultLabelX: t.x + t.w + 56,
      defaultLabelY: (y1 + y2) / 2
    };
  }
  if (kind === "trench_sidewall_oxide") {
    const ox = Math.max(2, t.oxideThick);
    const midY = t.y + t.h * 0.42;
    const taperAtMid = t.taper * 0.42;
    if (loc === "right_sidewall") {
      const outerX2 = t.x + t.w - taperAtMid;
      return {
        x1: outerX2 - ox,
        y1: midY,
        x2: outerX2,
        y2: midY,
        defaultLabelX: outerX2 + 58,
        defaultLabelY: midY - 12
      };
    }
    const outerX = t.x + taperAtMid;
    return {
      x1: outerX,
      y1: midY,
      x2: outerX + ox,
      y2: midY,
      defaultLabelX: outerX - 58,
      defaultLabelY: midY - 12
    };
  }
  if (kind === "trench_bottom_oxide") {
    const ox = Math.max(2, t.oxideThick);
    const cx = t.x + t.w / 2;
    const by = t.y + t.h;
    return {
      x1: cx,
      y1: by - ox,
      x2: cx,
      y2: by,
      defaultLabelX: cx + 64,
      defaultLabelY: by + 26
    };
  }
  if ((kind === "pitch" || kind === "spacing") && secondary) {
    return computePairwiseEndpoints(t, secondary, kind);
  }
  return null;
}
function computeBranchFeatureEndpoints(b, kind) {
  const solved = solveBranchGeometry(b);
  const tipX = solved.ok ? solved.data.tipX : b.originX + b.length;
  const tipY = solved.ok ? solved.data.tipY : b.originY;
  if (kind === "branch_length") {
    const dx = tipX - b.originX;
    const dy = tipY - b.originY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * 16;
    const ny = dx / len * 16;
    return {
      x1: b.originX + nx,
      y1: b.originY + ny,
      x2: tipX + nx,
      y2: tipY + ny,
      defaultLabelX: (b.originX + tipX) / 2 + nx * 1.8,
      defaultLabelY: (b.originY + tipY) / 2 + ny * 1.8
    };
  }
  if (kind === "branch_angle") {
    return {
      x1: b.originX,
      y1: b.originY,
      x2: b.originX + 26,
      y2: b.originY,
      defaultLabelX: b.originX + 42,
      defaultLabelY: b.originY - 14
    };
  }
  return null;
}
function computePairwiseEndpoints(a, b, kind) {
  const ba = getNodeBounds(a);
  const bb = getNodeBounds(b);
  const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba];
  const topY = Math.min(left.y, right.y) - (kind === "pitch" ? 38 : 22);
  if (kind === "pitch") {
    const x12 = left.x + left.w / 2;
    const x22 = right.x + right.w / 2;
    return {
      x1: x12,
      y1: topY,
      x2: x22,
      y2: topY,
      defaultLabelX: (x12 + x22) / 2,
      defaultLabelY: topY - 14
    };
  }
  const x1 = left.x + left.w;
  const x2 = right.x;
  return {
    x1,
    y1: topY,
    x2,
    y2: topY,
    defaultLabelX: (x1 + x2) / 2,
    defaultLabelY: topY - 14
  };
}

// src/features/profile/annotations/specDimensions.ts
var DEFAULT_DIMENSION_GROUP_PRESETS = [
  { id: "dg_trench", name: "Trench Geometry", color: "#2563eb" },
  { id: "dg_oxide", name: "Oxide Thickness", color: "#0d9488" },
  { id: "dg_layer", name: "Layer Thickness", color: "#7c3aed" },
  { id: "dg_implant", name: "Implant Profile", color: "#d97706" },
  { id: "dg_pitch", name: "Cell Pitch & Spacing", color: "#dc2626" },
  { id: "dg_contact", name: "Contact", color: "#475569" }
];
function defaultGroupKeyForFeature(kind) {
  if (kind === "trench_sidewall_oxide" || kind === "trench_bottom_oxide") return "dg_oxide";
  if (kind === "layer_thickness") return "dg_layer";
  if (kind === "implant_depth" || kind === "implant_width") return "dg_implant";
  if (kind === "pitch" || kind === "spacing") return "dg_pitch";
  return "dg_trench";
}
function formatSpecWithPrecision(spec, precision) {
  const u = spec.unit === "um" ? "\u03BCm" : spec.unit === "A" ? "\xC5" : spec.unit === "deg" ? "\xB0" : spec.unit === "ratio" ? "" : spec.unit;
  const fmt = (n) => {
    if (precision !== void 0 && Number.isInteger(precision) && precision >= 0 && precision <= 4) {
      return n.toFixed(precision);
    }
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
  };
  if (spec.nominal !== void 0 && spec.min !== void 0 && spec.max !== void 0) {
    const plus = Number((spec.max - spec.nominal).toFixed(4));
    const minus = Number((spec.nominal - spec.min).toFixed(4));
    if (Math.abs(plus - minus) < 1e-6 && plus > 0) {
      return `${fmt(spec.nominal)} \xB1 ${fmt(plus)} ${u}`.trim();
    }
    return `${fmt(spec.nominal)} (${fmt(spec.min)}\u2013${fmt(spec.max)}) ${u}`.trim();
  }
  if (spec.nominal !== void 0) return `${fmt(spec.nominal)} ${u}`.trim();
  if (spec.min !== void 0 && spec.max !== void 0) return `${fmt(spec.min)}\u2013${fmt(spec.max)} ${u}`.trim();
  if (spec.min !== void 0) return `\u2265 ${fmt(spec.min)} ${u}`.trim();
  if (spec.max !== void 0) return `\u2264 ${fmt(spec.max)} ${u}`.trim();
  return "";
}
function formatDimensionLabel(dim, spec, fallbackText) {
  const valueText = spec ? formatSpecWithPrecision(spec, dim.precision) : fallbackText ?? "";
  const namePart = dim.showName !== false && dim.displayName?.trim() ? dim.displayName.trim() : "";
  const numPart = dim.dimNumber?.trim() ? `[${dim.dimNumber.trim()}] ` : "";
  if (dim.status === "detached") {
    const base = namePart || dim.name || "\u6A19\u7DDA";
    return `${numPart}[\u5DF2\u5931\u806F] ${base}`.trim();
  }
  if (!valueText) {
    const base = namePart || dim.name || "\u5F85\u88DC\u898F\u683C";
    return `${numPart}${base} (\u5F85\u88DC\u898F\u683C)`.trim();
  }
  return namePart ? `${numPart}${namePart}: ${valueText}` : `${numPart}${valueText}`;
}
function allocateNextDimNumber(doc, artboardId, extraUsed = /* @__PURE__ */ new Set()) {
  const ab = doc.artboards.find((a) => a.id === artboardId);
  const usedNums = /* @__PURE__ */ new Set();
  const usedStrings = new Set(extraUsed);
  for (const nid of ab?.nodeIds ?? []) {
    const n = doc.nodes[nid];
    if (n?.type === "dimension" && n.dimNumber) {
      usedStrings.add(n.dimNumber.trim());
      const m = /^D(\d+)$/i.exec(n.dimNumber.trim());
      if (m) usedNums.add(Number(m[1]));
    }
  }
  for (const s of extraUsed) {
    const m = /^D(\d+)$/i.exec(s.trim());
    if (m) usedNums.add(Number(m[1]));
  }
  let idx = 1;
  while (usedNums.has(idx) || usedStrings.has(`D${idx}`)) idx++;
  const allocated = `D${idx}`;
  extraUsed.add(allocated);
  return allocated;
}
function buildAutoDimKey(targetNodeId, featureKind, location, secondaryTargetNodeId) {
  return `${targetNodeId}:${secondaryTargetNodeId ?? ""}:${featureKind}:${location}`;
}
function resolveSpecForNodeParam(node, paramKey, featureKind) {
  if (paramKey && node.specs?.[paramKey]) {
    return { spec: node.specs[paramKey] };
  }
  if (node.type === "trench" && (featureKind === "trench_bottom_oxide" || paramKey === "bottomOxideThick")) {
    if (node.specs?.bottomOxideThick) return { spec: node.specs.bottomOxideThick };
    if (node.specs?.oxideThick) return { spec: node.specs.oxideThick };
  }
  if (node.type === "trench" && (featureKind === "trench_sidewall_oxide" || paramKey === "sidewallOxide")) {
    if (node.specs?.sidewallOxide) return { spec: node.specs.sidewallOxide };
    if (node.specs?.oxideThick) return { spec: node.specs.oxideThick };
  }
  if (node.type === "layer" && (paramKey === "thickness" || featureKind === "layer_thickness")) {
    if (node.specs?.thickness) return { spec: node.specs.thickness };
    if (node.physicalSpec?.trim()) return { spec: null, fallbackText: node.physicalSpec.trim() };
  }
  if (node.type === "implant" && (paramKey === "depth" || paramKey === "height")) {
    if (node.specs?.depth) return { spec: node.specs.depth };
    if (node.specs?.height) return { spec: node.specs.height };
  }
  return { spec: null };
}
function syncDimensionsForNodes(doc, changedNodeIds) {
  const changed = new Set(changedNodeIds);
  if (!changed.size) return [];
  const updated = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "dimension") continue;
    const hitsPrimary = Boolean(node.targetNodeId && changed.has(node.targetNodeId));
    const hitsSecondary = Boolean(node.secondaryTargetNodeId && changed.has(node.secondaryTargetNodeId));
    if (!hitsPrimary && !hitsSecondary) continue;
    const target = node.targetNodeId ? doc.nodes[node.targetNodeId] : void 0;
    const secondary = node.secondaryTargetNodeId ? doc.nodes[node.secondaryTargetNodeId] : void 0;
    if (!target || node.secondaryTargetNodeId && !secondary) continue;
    if (node.featureKind === "trench_bottom_oxide" && target.type === "trench" && (target.bottomEtch || target.oxideThick <= 0)) {
      node.status = "detached";
      node.statusReason = "\u5E95\u90E8\u6C27\u5316\u819C\u5DF2\u79FB\u9664";
      if (!node.manualLabelText) node.label = formatDimensionLabel(node, null);
      updated.push(node.id);
      continue;
    }
    if (node.featureKind === "trench_sidewall_oxide" && target.type === "trench" && target.oxideThick <= 0) {
      node.status = "detached";
      node.statusReason = "\u5074\u58C1\u6C27\u5316\u819C\u539A\u5EA6\u70BA 0";
      if (!node.manualLabelText) node.label = formatDimensionLabel(node, null);
      updated.push(node.id);
      continue;
    }
    if (node.featureKind && node.featureKind !== "manual") {
      const prevMidX = (node.x1 + node.x2) / 2;
      const prevMidY = (node.y1 + node.y2) / 2;
      const ep = computeFeatureEndpoints(target, node.featureKind, node.location ?? "center", secondary);
      if (ep) {
        node.x1 = Number(ep.x1.toFixed(2));
        node.y1 = Number(ep.y1.toFixed(2));
        node.x2 = Number(ep.x2.toFixed(2));
        node.y2 = Number(ep.y2.toFixed(2));
        const nextMidX = (node.x1 + node.x2) / 2;
        const nextMidY = (node.y1 + node.y2) / 2;
        if (node.manualLabelPos && node.labelX !== void 0 && node.labelY !== void 0) {
          node.labelX = Number((node.labelX + (nextMidX - prevMidX)).toFixed(2));
          node.labelY = Number((node.labelY + (nextMidY - prevMidY)).toFixed(2));
        } else if (!node.manualLabelPos) {
          node.labelX = Number(ep.defaultLabelX.toFixed(2));
          node.labelY = Number(ep.defaultLabelY.toFixed(2));
        }
        updated.push(node.id);
      }
    }
    if (node.autoSync !== false && node.targetParam) {
      const resolved = resolveSpecForNodeParam(target, node.targetParam, node.featureKind);
      if (resolved.spec || resolved.fallbackText) {
        node.status = "ok";
        node.statusReason = void 0;
        if (!node.manualLabelText) {
          node.label = formatDimensionLabel(node, resolved.spec, resolved.fallbackText);
        }
      }
    }
  }
  return updated;
}
function syncDimensionsForSpecChange(doc, nodeId, paramKey, spec) {
  const updated = [];
  const target = doc.nodes[nodeId];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "dimension" || node.targetNodeId !== nodeId) continue;
    const matchesParam = node.targetParam === paramKey || paramKey === "oxideThick" && (node.featureKind === "trench_sidewall_oxide" || node.featureKind === "trench_bottom_oxide") && !target?.specs?.[node.targetParam ?? ""];
    if (!matchesParam) continue;
    if (spec === null) {
      node.status = "missing_spec";
      node.statusReason = "\u5DE5\u7A0B\u898F\u683C\u5DF2\u89E3\u9664";
      if (!node.manualLabelText) {
        node.label = formatDimensionLabel(node, null);
      }
      updated.push(node.id);
    } else if (node.autoSync !== false) {
      node.status = "ok";
      node.statusReason = void 0;
      if (!node.manualLabelText) {
        if (!node.dimNumber && !node.displayName && !node.featureKind) {
          node.label = formatSpecWithPrecision(spec, node.precision);
        } else {
          node.label = formatDimensionLabel(node, spec);
        }
      }
      updated.push(node.id);
    }
  }
  return updated;
}
function detachDimensionsForRemovedTargets(doc, removedIds, reason = "\u76EE\u6A19\u7D50\u69CB\u5DF2\u522A\u9664") {
  const removed = new Set(removedIds);
  if (!removed.size) return [];
  const updated = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "dimension") continue;
    const hitPrimary = Boolean(node.targetNodeId && removed.has(node.targetNodeId));
    const hitSecondary = Boolean(node.secondaryTargetNodeId && removed.has(node.secondaryTargetNodeId));
    if (!hitPrimary && !hitSecondary) continue;
    if (hitPrimary) node.targetNodeId = void 0;
    if (hitSecondary) node.secondaryTargetNodeId = void 0;
    node.status = "detached";
    node.statusReason = reason;
    if (!node.manualLabelText) {
      node.label = formatDimensionLabel(node, null);
    }
    updated.push(node.id);
  }
  return updated;
}
function detachParametricDimensionsOnConvert(doc, nodeId) {
  const updated = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "dimension" || node.targetNodeId !== nodeId) continue;
    if (node.featureKind && node.featureKind !== "manual") {
      node.status = "detached";
      node.statusReason = "\u76EE\u6A19\u5DF2\u8F49\u70BA\u81EA\u7531\u8DEF\u5F91\uFF0C\u7121\u6CD5\u81EA\u52D5\u8FFD\u8E64\u53C3\u6578\u5E7E\u4F55";
      if (!node.manualLabelText) {
        node.label = formatDimensionLabel(node, null);
      }
      updated.push(node.id);
    }
  }
  return updated;
}
function resolveInitialLabelCollisions(dims, ab) {
  const placed = [];
  const pillW = (d) => Math.max(72, d.label.length * 6.5 + 16);
  const pillH = 20;
  for (const d of dims) {
    if (d.manualLabelPos) {
      const lx = d.labelX ?? (d.x1 + d.x2) / 2;
      const ly = d.labelY ?? (d.y1 + d.y2) / 2;
      placed.push({ x: lx - pillW(d) / 2, y: ly - pillH / 2, w: pillW(d), h: pillH });
    }
  }
  for (const d of dims) {
    if (d.manualLabelPos) continue;
    let lx = d.labelX ?? (d.x1 + d.x2) / 2;
    let ly = d.labelY ?? (d.y1 + d.y2) / 2;
    const w = pillW(d);
    const isHorizontal = Math.abs(d.x2 - d.x1) >= Math.abs(d.y2 - d.y1);
    for (let attempt = 0; attempt < 12; attempt++) {
      const box = { x: lx - w / 2, y: ly - pillH / 2, w, h: pillH };
      const overlaps = placed.some(
        (p) => box.x < p.x + p.w + 4 && box.x + box.w + 4 > p.x && box.y < p.y + p.h + 3 && box.y + box.h + 3 > p.y
      );
      if (!overlaps) break;
      if (isHorizontal) {
        ly += attempt % 2 === 0 ? -22 : 22;
      } else {
        ly += 22;
      }
    }
    lx = Math.max(w / 2 + 6, Math.min(ab.width - w / 2 - 6, lx));
    ly = Math.max(28, Math.min(ab.height - 14, ly));
    d.labelX = Number(lx.toFixed(2));
    d.labelY = Number(ly.toFixed(2));
    placed.push({ x: lx - w / 2, y: ly - pillH / 2, w, h: pillH });
  }
}

// src/features/profile/annotations/autoDimension.ts
var STRUCTURAL_TYPES = /* @__PURE__ */ new Set(["layer", "trench", "branch", "implant", "path"]);
var ANGLE_FEATURES = /* @__PURE__ */ new Set(["trench_taper_angle", "branch_angle"]);
function isCalibrationReliable(ab) {
  if (ab.scaleMode !== "calibrated" || !ab.calibration || !(ab.calibration.pxPerUm > 0)) return false;
  if (ab.styleOverrides?.nonUniformHint) return false;
  if (ab.referenceImage) {
    if (ab.referenceImage.distorted) return false;
    if (ab.referenceImage.pixelWidth && ab.referenceImage.pixelHeight && !transform(ab.referenceImage).reliable) {
      return false;
    }
  }
  return true;
}
function pxToCalibratedLength(ab, px) {
  if (!isCalibrationReliable(ab) || !ab.calibration || !(px > 0) || !Number.isFinite(px)) return void 0;
  const um = px / ab.calibration.pxPerUm;
  if (ab.calibration.unit === "nm" || um < 0.2) {
    return { value: Number((um * 1e3).toFixed(1)), unit: "nm" };
  }
  return { value: Number(um.toFixed(3)), unit: "um" };
}
function getCalibratedFeatureValue(ab, node, featureKind, secondary) {
  if (featureKind === "manual") return void 0;
  if (!isCalibrationReliable(ab)) return void 0;
  if (ANGLE_FEATURES.has(featureKind)) {
    if (featureKind === "trench_taper_angle" && node.type === "trench") {
      if (!(node.h > 0) || !(node.taper >= 0) || !Number.isFinite(node.h) || !Number.isFinite(node.taper)) return void 0;
      const deg = Math.atan2(node.h, node.taper) * (180 / Math.PI);
      return Number.isFinite(deg) ? { value: Number(deg.toFixed(2)), unit: "deg" } : void 0;
    }
    if (featureKind === "branch_angle" && node.type === "branch") {
      return Number.isFinite(node.angleDeg) ? { value: Number(node.angleDeg.toFixed(2)), unit: "deg" } : void 0;
    }
    return void 0;
  }
  let rawPx;
  if (featureKind === "layer_thickness" && node.type === "layer") {
    if (node.thin) return void 0;
    rawPx = node.h;
  } else if (node.type === "trench") {
    if (featureKind === "trench_depth") rawPx = node.h;
    else if (featureKind === "trench_top_width") rawPx = node.w;
    else if (featureKind === "trench_bottom_width") rawPx = node.w - 2 * node.taper;
    else if (featureKind === "trench_radius") rawPx = node.radius;
    else if (featureKind === "trench_sidewall_oxide" || featureKind === "trench_bottom_oxide") rawPx = node.oxideThick;
  } else if (node.type === "implant") {
    if (featureKind === "implant_depth") rawPx = node.h;
    else if (featureKind === "implant_width") rawPx = node.w;
  } else if (node.type === "branch" && featureKind === "branch_length") {
    rawPx = node.length;
  }
  if ((featureKind === "pitch" || featureKind === "spacing") && secondary) {
    const ba = getNodeBounds(node);
    const bb = getNodeBounds(secondary);
    const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba];
    rawPx = featureKind === "pitch" ? Math.abs(right.x + right.w / 2 - (left.x + left.w / 2)) : right.x - (left.x + left.w);
  }
  if (rawPx === void 0 || !(rawPx > 0)) return void 0;
  return pxToCalibratedLength(ab, rawPx);
}
function findExistingDimension(doc, ab, autoKey, targetNodeId, featureKind, location, targetParam, secondaryTargetNodeId) {
  for (const nid of ab.nodeIds) {
    const n = doc.nodes[nid];
    if (!n || n.type !== "dimension") continue;
    if (n.autoKey && n.autoKey === autoKey) return n;
    if (n.targetNodeId === targetNodeId && (n.secondaryTargetNodeId ?? void 0) === secondaryTargetNodeId && n.featureKind === featureKind && (n.location ?? "center") === location) {
      return n;
    }
    if (!n.featureKind && !secondaryTargetNodeId && n.targetNodeId === targetNodeId && n.targetParam === targetParam) {
      return n;
    }
  }
  return void 0;
}
function resolveGroupMeta(doc, featureKind) {
  const presetId = defaultGroupKeyForFeature(featureKind);
  const existing = (doc.dimensionGroups ?? []).find((g) => g.id === presetId);
  if (existing) return { id: existing.id, name: existing.name };
  const preset = DEFAULT_DIMENSION_GROUP_PRESETS.find((p) => p.id === presetId) ?? DEFAULT_DIMENSION_GROUP_PRESETS[0];
  return { id: preset.id, name: preset.name };
}
function pushCandidate(out, doc, ab, node, featureKind, location, targetParam, displayName, secondary, includeMissingSpec = true) {
  const ep = computeFeatureEndpoints(node, featureKind, location, secondary);
  if (!ep) return;
  const autoKey = buildAutoDimKey(node.id, featureKind, location, secondary?.id);
  const existing = findExistingDimension(doc, ab, autoKey, node.id, featureKind, location, targetParam, secondary?.id);
  const resolved = resolveSpecForNodeParam(node, targetParam, featureKind);
  const calVal = !resolved.spec && !resolved.fallbackText ? getCalibratedFeatureValue(ab, node, featureKind, secondary) : void 0;
  const effectiveSpec = resolved.spec ?? (calVal ? { nominal: calVal.value, unit: calVal.unit } : null);
  const hasValue = Boolean(effectiveSpec || resolved.fallbackText);
  if (!hasValue && !includeMissingSpec && !existing) return;
  const grp = resolveGroupMeta(doc, featureKind);
  const tempDim = {
    id: "preview",
    type: "dimension",
    name: displayName,
    visible: true,
    locked: false,
    x1: ep.x1,
    y1: ep.y1,
    x2: ep.x2,
    y2: ep.y2,
    label: "",
    displayName,
    showName: true,
    status: hasValue ? "ok" : "missing_spec"
  };
  const previewLabel = formatDimensionLabel(tempDim, effectiveSpec, resolved.fallbackText);
  out.push({
    autoKey,
    targetNodeId: node.id,
    secondaryTargetNodeId: secondary?.id,
    targetName: secondary ? `${node.name} \u2194 ${secondary.name}` : node.name,
    featureKind,
    location,
    targetParam,
    displayName,
    groupId: grp.id,
    groupName: grp.name,
    x1: Number(ep.x1.toFixed(2)),
    y1: Number(ep.y1.toFixed(2)),
    x2: Number(ep.x2.toFixed(2)),
    y2: Number(ep.y2.toFixed(2)),
    labelX: Number(ep.defaultLabelX.toFixed(2)),
    labelY: Number(ep.defaultLabelY.toFixed(2)),
    spec: resolved.spec,
    fallbackText: resolved.fallbackText,
    calibratedValue: calVal,
    state: existing ? "existing" : "new",
    status: hasValue ? "ok" : "missing_spec",
    existingDimId: existing?.id,
    reason: existing ? `\u5DF2\u6709\u6A19\u7DDA ${existing.dimNumber ? `[${existing.dimNumber}] ` : ""}${existing.name}\uFF08\u4E0D\u6703\u91CD\u8907\u5EFA\u7ACB\uFF09` : hasValue ? calVal ? "\u4F86\u81EA\u5DF2\u6821\u6B63\u7B49\u6BD4\u4F8B\u5E7E\u4F55\u63A8\u7B97\uFF08\u975E\u8A2D\u8A08\u6A19\u7A31\uFF0C\u4E0D\u5BEB\u5165\u898F\u683C\uFF09" : "\u4F86\u81EA\u7BC0\u9EDE\u5DE5\u7A0B\u898F\u683C" : "\u5C1A\u7121\u5DE5\u7A0B\u898F\u683C\u503C\uFF08\u53EF\u50C5\u986F\u793A\u540D\u7A31\u6216\u65BC\u6B64\u88DC\u503C\uFF0C\u4E0D\u4EE5\u793A\u610F\u50CF\u7D20\u5145\u6578\uFF09",
    previewLabel
  });
}
function generateAutoDimensionCandidates(doc, opts = {}) {
  const ab = getActiveArtboard(doc, opts.artboardId);
  const includeMissing = opts.includeMissingSpec !== false;
  const rawSel = (opts.selectedIds ?? []).filter((id) => ab.nodeIds.includes(id) && Boolean(doc.nodes[id]));
  const expandedSel = rawSel.length ? expandWithGroupDescendants(doc, rawSel).filter((n) => n.visible && STRUCTURAL_TYPES.has(n.type)) : [];
  const scope = expandedSel.length > 0 ? "selection" : "artboard";
  const targets = scope === "selection" ? expandedSel : ab.nodeIds.map((id) => doc.nodes[id]).filter((n) => Boolean(n && n.visible && STRUCTURAL_TYPES.has(n.type)));
  const scopeLabel = scope === "selection" ? `\u5DF2\u9078\u53D6 ${targets.length} \u500B\u7D50\u69CB\uFF08${targets.slice(0, 3).map((n) => n.name).join("\u3001")}${targets.length > 3 ? "\u2026" : ""}\uFF09` : `\u76EE\u524D\u756B\u677F\u300C${ab.name}\u300D\u5168\u90E8\u53EF\u898B\u7D50\u69CB\uFF08${targets.length} \u500B\uFF09`;
  const candidates = [];
  for (const node of targets) {
    if (node.type === "layer") {
      pushCandidate(candidates, doc, ab, node, "layer_thickness", "right", "thickness", `${node.name} \u539A\u5EA6`, void 0, includeMissing);
    } else if (node.type === "trench") {
      pushCandidate(candidates, doc, ab, node, "trench_depth", "right", "depth", `${node.name} \u6DF1\u5EA6`, void 0, includeMissing);
      pushCandidate(candidates, doc, ab, node, "trench_top_width", "top", "width", `${node.name} \u4E0A\u5BEC`, void 0, includeMissing);
      if (node.taper > 0 || node.specs?.bottomWidth) {
        pushCandidate(candidates, doc, ab, node, "trench_bottom_width", "bottom", "bottomWidth", `${node.name} \u5E95\u5BEC`, void 0, includeMissing);
      }
      if (node.radius > 0 && (node.specs?.radius || includeMissing)) {
        pushCandidate(candidates, doc, ab, node, "trench_radius", "bottom", "radius", `${node.name} \u5E95\u5713\u89D2`, void 0, includeMissing);
      }
      if (node.taper > 0 && (node.specs?.taperAngle || ab.scaleMode === "calibrated")) {
        pushCandidate(candidates, doc, ab, node, "trench_taper_angle", "right", "taperAngle", `${node.name} \u5074\u58C1\u89D2`, void 0, includeMissing);
      }
      if (node.oxideThick > 0) {
        pushCandidate(candidates, doc, ab, node, "trench_sidewall_oxide", "left_sidewall", node.specs?.sidewallOxide ? "sidewallOxide" : "oxideThick", `${node.name} \u5074\u58C1\u6C27\u5316\u539A`, void 0, includeMissing);
        if (!node.bottomEtch) {
          pushCandidate(candidates, doc, ab, node, "trench_bottom_oxide", "bottom", node.specs?.bottomOxideThick ? "bottomOxideThick" : "oxideThick", `${node.name} \u5E95\u90E8\u6C27\u5316\u539A`, void 0, includeMissing);
        }
      }
      if (node.stepped) {
        const b = getNodeBounds(node);
        const grp = resolveGroupMeta(doc, "trench_top_width");
        candidates.push({
          autoKey: buildAutoDimKey(node.id, "manual", "custom"),
          targetNodeId: node.id,
          targetName: node.name,
          featureKind: "manual",
          location: "custom",
          targetParam: "steppedWidth",
          displayName: `${node.name} \u968E\u68AF\u6BB5\u5BEC\u5EA6`,
          groupId: grp.id,
          groupName: grp.name,
          x1: b.x,
          y1: b.y + b.h * node.stepped.depthRatio,
          x2: b.x + b.w,
          y2: b.y + b.h * node.stepped.depthRatio,
          labelX: b.x + b.w / 2,
          y2Label: 0,
          labelY: b.y + b.h * node.stepped.depthRatio - 14,
          spec: node.specs?.steppedWidth ?? null,
          state: "ambiguous",
          status: "needs_anchor",
          reason: "\u968E\u68AF\u6E9D\u69FD\u542B\u591A\u6BB5\u5BEC\u5EA6\uFF0C\u5EFA\u8B70\u624B\u52D5\u6307\u5B9A\u91CF\u6E2C\u7AEF\u9EDE\u6216\u9078\u64C7\u5C0D\u61C9\u6BB5",
          previewLabel: `${node.name} \u968E\u68AF\u5BEC\u5EA6 (\u5F85\u6307\u5B9A\u7AEF\u9EDE)`
        });
      }
    } else if (node.type === "implant") {
      pushCandidate(candidates, doc, ab, node, "implant_depth", "right", node.specs?.depth ? "depth" : "height", `${node.name} \u6DF1\u5EA6`, void 0, includeMissing);
      pushCandidate(candidates, doc, ab, node, "implant_width", "bottom", "width", `${node.name} \u5BEC\u5EA6`, void 0, includeMissing);
    } else if (node.type === "branch") {
      pushCandidate(candidates, doc, ab, node, "branch_length", "center", "length", `${node.name} \u9577\u5EA6`, void 0, includeMissing);
      pushCandidate(candidates, doc, ab, node, "branch_angle", "center", "angleDeg", `${node.name} \u89D2\u5EA6`, void 0, includeMissing);
    } else if (node.type === "path") {
      const b = getNodeBounds(node);
      const grp = resolveGroupMeta(doc, "manual");
      candidates.push({
        autoKey: buildAutoDimKey(node.id, "manual", "custom"),
        targetNodeId: node.id,
        targetName: node.name,
        featureKind: "manual",
        location: "custom",
        targetParam: "custom",
        displayName: `${node.name} \u81EA\u8A02\u91CF\u6E2C`,
        groupId: grp.id,
        groupName: grp.name,
        x1: b.x,
        y1: b.y - 12,
        x2: b.x + b.w,
        y2: b.y - 12,
        labelX: b.x + b.w / 2,
        labelY: b.y - 26,
        spec: null,
        state: "ambiguous",
        status: "needs_anchor",
        reason: "\u81EA\u7531\u8DEF\u5F91\u7121\u6CD5\u552F\u4E00\u5224\u65B7\u91CF\u6E2C\u7279\u5FB5\uFF0C\u8ACB\u63A1\u7528\u5F8C\u624B\u52D5\u62D6\u66F3\u7AEF\u9EDE\u4E26\u8F38\u5165\u5DE5\u7A0B\u898F\u683C",
        previewLabel: `${node.name} (\u624B\u52D5\u7AEF\u9EDE)`
      });
    }
  }
  const trenches = targets.filter((n) => n.type === "trench").sort((a, b) => a.x - b.x);
  for (let i = 0; i < trenches.length - 1; i++) {
    const a = trenches[i];
    const b = trenches[i + 1];
    if (b.x > a.x + a.w + 4) {
      pushCandidate(candidates, doc, ab, a, "pitch", "between", "pitch", "Cell Pitch", b, includeMissing);
      pushCandidate(candidates, doc, ab, a, "spacing", "between", "spacing", "Trench \u9593\u8DDD", b, includeMissing);
    }
  }
  return {
    artboardId: ab.id,
    artboardName: ab.name,
    scope,
    scopeLabel,
    candidates,
    newCount: candidates.filter((c) => c.state === "new").length,
    existingCount: candidates.filter((c) => c.state === "existing").length,
    ambiguousCount: candidates.filter((c) => c.state === "ambiguous").length
  };
}
function buildAutoDimensionCommands(doc, selectedCandidates, opts = {}) {
  const ab = getActiveArtboard(doc, opts.artboardId);
  const cmds = [];
  const existingGroupIds = new Set((doc.dimensionGroups ?? []).map((g) => g.id));
  const createdGroupIds = /* @__PURE__ */ new Set();
  const usedNumbers = /* @__PURE__ */ new Set();
  const existingDims = ab.nodeIds.map((id) => doc.nodes[id]).filter((n) => Boolean(n && n.type === "dimension"));
  const newDims = [];
  for (const c of selectedCandidates) {
    if (c.state === "existing") continue;
    const groupId = opts.overrideGroupId ?? c.groupId;
    if (groupId && !existingGroupIds.has(groupId) && !createdGroupIds.has(groupId)) {
      const preset = DEFAULT_DIMENSION_GROUP_PRESETS.find((p) => p.id === groupId);
      cmds.push({
        type: "dim_group.create",
        id: groupId,
        name: preset?.name ?? c.groupName,
        color: preset?.color ?? "#2563eb",
        visible: true
      });
      createdGroupIds.add(groupId);
    }
    const overrideSpec = opts.overrideSpecs?.[c.autoKey];
    if (overrideSpec && c.targetParam && c.targetParam !== "custom") {
      cmds.push({
        type: "spec.set",
        nodeId: c.targetNodeId,
        paramKey: c.targetParam,
        spec: overrideSpec
      });
    }
    const effectiveSpec = overrideSpec ?? c.spec ?? (c.calibratedValue ? { nominal: c.calibratedValue.value, unit: c.calibratedValue.unit } : null);
    const dimNumber = allocateNextDimNumber(doc, ab.id, usedNumbers);
    const status = c.state === "ambiguous" && !overrideSpec ? "needs_anchor" : effectiveSpec || c.fallbackText ? "ok" : "missing_spec";
    const dimNode = {
      id: nextUid("dm"),
      type: "dimension",
      name: `${dimNumber} ${c.displayName}`,
      visible: true,
      locked: false,
      x1: c.x1,
      y1: c.y1,
      x2: c.x2,
      y2: c.y2,
      label: "",
      targetNodeId: c.targetNodeId,
      secondaryTargetNodeId: c.secondaryTargetNodeId,
      targetParam: c.targetParam,
      featureKind: c.featureKind,
      location: c.location,
      autoSync: true,
      dimNumber,
      manualNumber: false,
      dimGroupId: groupId ?? null,
      labelX: c.labelX,
      labelY: c.labelY,
      manualLabelPos: false,
      manualLabelText: false,
      displayName: c.displayName,
      showName: true,
      status,
      statusReason: status === "missing_spec" ? "\u5C1A\u7121\u5DE5\u7A0B\u898F\u683C\u503C" : status === "needs_anchor" ? "\u8ACB\u78BA\u8A8D\u91CF\u6E2C\u7AEF\u9EDE" : void 0,
      autoKey: c.autoKey,
      roleTag: c.groupName
    };
    dimNode.label = formatDimensionLabel(dimNode, effectiveSpec, c.fallbackText);
    newDims.push(dimNode);
  }
  const combined = [
    ...existingDims.map((d) => ({ ...d, manualLabelPos: true })),
    ...newDims
  ];
  resolveInitialLabelCollisions(combined, ab);
  for (const dimNode of newDims) {
    cmds.push({ type: "node.add", node: dimNode, artboardId: ab.id });
  }
  return cmds;
}

// src/features/profile/commands/provenanceGuard.ts
var PROTECTED_SOURCES = /* @__PURE__ */ new Set([
  "user_specified",
  "manual_trace",
  "enterprise_spec",
  "approved"
]);
function isNodeProtected(node) {
  if (!node) return false;
  if (node.provenance?.lockedByUser) return true;
  const src = node.provenance?.source;
  return Boolean(src && PROTECTED_SOURCES.has(src));
}
function protectErr(targetId, reason) {
  return { ok: false, code: "PROVENANCE_PROTECTED", targetId, reason };
}
function checkIdsProtected(doc, ids, action) {
  for (const id of ids) {
    const node = doc.nodes[id];
    if (!node) continue;
    if (isNodeProtected(node)) {
      return protectErr(id, `AI \u4E0D\u53EF${action}\u53D7\u4FDD\u8B77\u7684\u7BC0\u9EDE\u300C${node.name}\u300D(${node.provenance?.source ?? "locked"})`);
    }
    if (node.type === "group") {
      const childErr = checkIdsProtected(doc, node.childIds, action);
      if (childErr) return childErr;
    }
  }
  return null;
}
function checkAiCommandGuard(doc, cmd, provenance) {
  if (provenance !== "ai_candidate") return null;
  if (cmd.type === "node.add") {
    const claimed = cmd.node.provenance?.source;
    if (claimed && claimed !== "ai_candidate") {
      return protectErr(cmd.node.id, `AI \u4E0D\u53EF\u507D\u9020\u4F86\u6E90\u6A19\u8A18 (${claimed})\uFF0C\u50C5\u80FD\u5EFA\u7ACB ai_candidate`);
    }
    return null;
  }
  if (cmd.type === "node.update") {
    const claimed = cmd.patch.provenance?.source;
    if (claimed && claimed !== "ai_candidate") {
      return protectErr(cmd.id, `AI \u4E0D\u53EF\u5C07\u7BC0\u9EDE\u4F86\u6E90\u4FEE\u6539\u70BA ${claimed}`);
    }
    return checkIdsProtected(doc, [cmd.id], "\u4FEE\u6539");
  }
  if (cmd.type === "node.delete") {
    return checkIdsProtected(doc, cmd.ids, "\u522A\u9664");
  }
  if (cmd.type === "doc.delete_artboard") {
    const ab = doc.artboards.find((a) => a.id === cmd.artboardId);
    if (ab) return checkIdsProtected(doc, ab.nodeIds, "\u900F\u904E\u522A\u9664\u756B\u677F\u9593\u63A5\u79FB\u9664");
    return null;
  }
  if (cmd.type === "node.boolean") {
    return checkIdsProtected(doc, cmd.ids, "\u900F\u904E\u5E03\u6797\u904B\u7B97\u66FF\u63DB");
  }
  if (cmd.type === "node.convert_to_path") {
    return checkIdsProtected(doc, [cmd.id], "\u8F49\u70BA\u81EA\u7531\u8DEF\u5F91\u4E26\u8986\u5BEB");
  }
  if (cmd.type === "trench.remove_film_region") {
    return checkIdsProtected(doc, [cmd.id], "\u4FEE\u6539\u819C\u5C64\u5340\u57DF");
  }
  if (cmd.type === "node.align") {
    return checkIdsProtected(doc, cmd.ids, "\u79FB\u52D5\u5C0D\u9F4A");
  }
  if (cmd.type === "node.set_parent" || cmd.type === "node.reorder") {
    return checkIdsProtected(doc, [cmd.id], "\u8B8A\u66F4\u5C64\u7D1A\u6216\u9806\u5E8F");
  }
  if (cmd.type === "node.z_order") {
    return checkIdsProtected(doc, cmd.ids, "\u8B8A\u66F4\u5716\u5C64\u9806\u5E8F");
  }
  if (cmd.type === "node.ungroup") {
    return checkIdsProtected(doc, [cmd.groupId], "\u89E3\u6563\u7FA4\u7D44");
  }
  if (cmd.type === "spec.set" || cmd.type === "spec.bind_shared" || cmd.type === "spec.unbind_shared" || cmd.type === "spec.add_measurement" || cmd.type === "spec.remove_measurement") {
    return checkIdsProtected(doc, [cmd.nodeId], "\u4FEE\u6539\u5DE5\u7A0B\u898F\u683C\u6216\u5BE6\u6E2C\u7D00\u9304");
  }
  if (cmd.type === "dim.assign_group") {
    return checkIdsProtected(doc, cmd.ids, "\u8B8A\u66F4\u6A19\u7DDA\u7FA4\u7D44");
  }
  if (cmd.type === "spec.create_shared" && cmd.bindTargets?.length) {
    return checkIdsProtected(doc, cmd.bindTargets.map((t) => t.nodeId), "\u7D81\u5B9A\u5171\u7528\u898F\u683C");
  }
  if (cmd.type === "spec.update_shared") {
    const boundIds = Object.values(doc.nodes).filter((n) => n.specs && Object.values(n.specs).some((s) => s.sharedVarId === cmd.varId)).map((n) => n.id);
    return checkIdsProtected(doc, boundIds, "\u900F\u904E\u5171\u7528\u8B8A\u6578\u4FEE\u6539\u5DE5\u7A0B\u898F\u683C");
  }
  if (cmd.type === "module.set_override" || cmd.type === "module.clear_override" || cmd.type === "module.upgrade_instance") {
    const instIds = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId).map((n) => n.id);
    return checkIdsProtected(doc, instIds, "\u4FEE\u6539\u6A21\u7D44\u5BE6\u4F8B");
  }
  if (cmd.type === "doc.auto_tidy") {
    const ab = doc.artboards.find((a) => a.id === (cmd.artboardId ?? doc.activeArtboardId));
    if (ab) {
      const calloutIds = ab.nodeIds.filter((id) => {
        const t = doc.nodes[id]?.type;
        return t === "callout" || t === "dimension";
      });
      return checkIdsProtected(doc, calloutIds, "\u81EA\u52D5\u6574\u7406\u79FB\u52D5");
    }
  }
  return null;
}

// src/features/profile/commands/wave2Handlers.ts
var LENGTH_UNITS = ["nm", "um", "A"];
function areUnitsCompatible(a, b) {
  if (a === b) return true;
  return LENGTH_UNITS.includes(a) && LENGTH_UNITS.includes(b);
}
function convertUnitValue(val, from, to) {
  if (from === to) return val;
  const toNm = (v, u) => u === "um" ? v * 1e3 : u === "A" ? v * 0.1 : v;
  const fromNm = (v, u) => u === "um" ? v / 1e3 : u === "A" ? v * 10 : v;
  if (LENGTH_UNITS.includes(from) && LENGTH_UNITS.includes(to)) return fromNm(toNm(val, from), to);
  return val;
}
function formatSpecLabel(spec) {
  const u = spec.unit === "um" ? "\u03BCm" : spec.unit === "A" ? "\xC5" : spec.unit === "deg" ? "\xB0" : spec.unit === "ratio" ? "" : spec.unit;
  const fmt = (n) => Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
  if (spec.nominal !== void 0 && spec.min !== void 0 && spec.max !== void 0) {
    const plus = Number((spec.max - spec.nominal).toFixed(3));
    const minus = Number((spec.nominal - spec.min).toFixed(3));
    if (Math.abs(plus - minus) < 1e-6 && plus > 0) {
      return `${fmt(spec.nominal)} \xB1 ${fmt(plus)} ${u}`.trim();
    }
    return `${fmt(spec.nominal)} (${fmt(spec.min)}\u2013${fmt(spec.max)}) ${u}`.trim();
  }
  if (spec.nominal !== void 0) return `${fmt(spec.nominal)} ${u}`.trim();
  if (spec.min !== void 0 && spec.max !== void 0) return `${fmt(spec.min)}\u2013${fmt(spec.max)} ${u}`.trim();
  if (spec.min !== void 0) return `\u2265 ${fmt(spec.min)} ${u}`.trim();
  if (spec.max !== void 0) return `\u2264 ${fmt(spec.max)} ${u}`.trim();
  return "";
}
function validateSpecRange(spec) {
  const { nominal, min, max, designValue } = spec;
  for (const v of [nominal, min, max, designValue]) {
    if (v !== void 0 && (!Number.isFinite(v) || spec.unit !== "deg" && v < 0)) {
      return "\u898F\u683C\u6578\u503C\u5FC5\u9808\u70BA\u6709\u9650\u975E\u8CA0\u6578";
    }
  }
  if (nominal === void 0 && min === void 0 && max === void 0 && designValue === void 0) {
    return "\u8ACB\u81F3\u5C11\u586B\u5BEB\u5BE6\u969B\u8A2D\u8A08\u503C\u3001\u6A19\u7A31\u503C\u6216\u4E0A\u4E0B\u9650\u4E4B\u4E00";
  }
  if (min !== void 0 && max !== void 0 && min > max) {
    return `\u4E0B\u9650 (${min}) \u4E0D\u53EF\u5927\u65BC\u4E0A\u9650 (${max})`;
  }
  if (nominal !== void 0 && min !== void 0 && nominal < min) {
    return `\u6A19\u7A31\u503C (${nominal}) \u4E0D\u53EF\u5C0F\u65BC\u4E0B\u9650 (${min})`;
  }
  if (nominal !== void 0 && max !== void 0 && nominal > max) {
    return `\u6A19\u7A31\u503C (${nominal}) \u4E0D\u53EF\u5927\u65BC\u4E0A\u9650 (${max})`;
  }
  return null;
}
function syncBoundDimensions(doc, nodeId, paramKey, spec) {
  syncDimensionsForSpecChange(doc, nodeId, paramKey, spec);
}
function applyParamToModuleNode(node, paramKey, value) {
  const rec = node;
  if (paramKey === "depth" && node.type === "trench" && typeof value === "number") {
    node.h = value;
    node.specs = { ...node.specs ?? {}, depth: { ...node.specs?.depth ?? { unit: "um" }, nominal: value } };
    return;
  }
  if (paramKey === "width" && (node.type === "trench" || node.type === "layer" || node.type === "implant") && typeof value === "number") {
    node.w = value;
    node.specs = { ...node.specs ?? {}, width: { ...node.specs?.width ?? { unit: "um" }, nominal: value } };
    return;
  }
  if (paramKey === "oxideThick" && (node.type === "trench" || node.type === "branch") && typeof value === "number") {
    node.oxideThick = value;
    return;
  }
  if (paramKey === "taper" && node.type === "trench" && typeof value === "number") {
    node.taper = value;
    return;
  }
  if (paramKey === "radius" && (node.type === "trench" || node.type === "implant") && typeof value === "number") {
    node.radius = value;
    return;
  }
  if (paramKey === "thickness" && node.type === "layer" && typeof value === "number") {
    node.specs = { ...node.specs ?? {}, thickness: { ...node.specs?.thickness ?? { unit: "nm" }, nominal: value } };
    return;
  }
  if (paramKey in rec && typeof rec[paramKey] === typeof value) {
    rec[paramKey] = value;
  }
}
function findMatchingNode(doc, artboardNodeIds, srcNode) {
  for (const nid of artboardNodeIds) {
    const cand = doc.nodes[nid];
    if (!cand || cand.type !== srcNode.type) continue;
    if (srcNode.moduleRef?.slotKey && cand.moduleRef?.slotKey === srcNode.moduleRef.slotKey) return cand;
    if (srcNode.roleTag && cand.roleTag === srcNode.roleTag) return cand;
  }
  return null;
}
function applyWave2Command(doc, cmd, provenance) {
  if (cmd.type === "spec.set") {
    const node = doc.nodes[cmd.nodeId];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.nodeId}`, targetId: cmd.nodeId };
    if (node.locked) return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A`, targetId: node.id };
    if (cmd.spec === null) {
      if (node.specs) delete node.specs[cmd.paramKey];
      syncBoundDimensions(doc, node.id, cmd.paramKey, null);
      return { ok: true, affectedIds: [node.id] };
    }
    const err = validateSpecRange(cmd.spec);
    if (err) return { ok: false, code: "SPEC_RANGE_INVALID", reason: err, targetId: node.id };
    const prev = node.specs?.[cmd.paramKey];
    const nextSpec = {
      ...deepClone(cmd.spec),
      designValue: cmd.spec.designValue !== void 0 ? cmd.spec.designValue : prev?.designValue,
      location: cmd.spec.location !== void 0 ? cmd.spec.location : prev?.location,
      sourceRef: cmd.spec.sourceRef !== void 0 ? cmd.spec.sourceRef : prev?.sourceRef,
      version: cmd.spec.version !== void 0 ? cmd.spec.version : prev?.version,
      sharedVarId: cmd.spec.sharedVarId !== void 0 ? cmd.spec.sharedVarId : prev?.sharedVarId,
      measurement: cmd.spec.measurement !== void 0 ? deepClone(cmd.spec.measurement) : prev?.measurement ? deepClone(prev.measurement) : void 0,
      measurements: cmd.spec.measurements !== void 0 ? deepClone(cmd.spec.measurements) : prev?.measurements ? deepClone(prev.measurements) : void 0,
      provenance: cmd.spec.provenance ?? { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
    };
    node.specs = { ...node.specs ?? {}, [cmd.paramKey]: nextSpec };
    if (node.type === "layer" && cmd.paramKey === "thickness") {
      node.physicalSpec = formatSpecLabel(nextSpec);
    }
    syncBoundDimensions(doc, node.id, cmd.paramKey, nextSpec);
    return { ok: true, affectedIds: [node.id] };
  }
  if (cmd.type === "spec.create_shared") {
    const err = validateSpecRange(cmd);
    if (err) return { ok: false, code: "SPEC_RANGE_INVALID", reason: err };
    if (!doc.sharedSpecs) doc.sharedSpecs = {};
    const id = cmd.varId || nextUid("svar");
    if (doc.sharedSpecs[id]) return { ok: false, code: "DUPLICATE_ID", reason: `\u5171\u7528\u8B8A\u6578 ${id} \u5DF2\u5B58\u5728`, targetId: id };
    doc.sharedSpecs[id] = {
      id,
      name: cmd.name.trim() || id,
      nominal: cmd.nominal,
      min: cmd.min,
      max: cmd.max,
      unit: cmd.unit,
      note: cmd.note
    };
    const affected = [];
    for (const t of cmd.bindTargets ?? []) {
      const node = doc.nodes[t.nodeId];
      if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7D81\u5B9A\u7BC0\u9EDE ${t.nodeId}`, targetId: t.nodeId };
      const existing = node.specs?.[t.paramKey];
      if (existing && !areUnitsCompatible(existing.unit, cmd.unit)) {
        return { ok: false, code: "UNIT_MISMATCH", reason: `\u55AE\u4F4D\u4E0D\u76F8\u5BB9\uFF1A${existing.unit} \u8207 ${cmd.unit}`, targetId: node.id };
      }
      const nextSpec = {
        nominal: cmd.nominal,
        min: cmd.min,
        max: cmd.max,
        unit: cmd.unit,
        sharedVarId: id,
        measurement: existing?.measurement ? deepClone(existing.measurement) : void 0,
        measurements: existing?.measurements ? deepClone(existing.measurements) : void 0,
        provenance: { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
      };
      node.specs = { ...node.specs ?? {}, [t.paramKey]: nextSpec };
      if (node.type === "layer" && t.paramKey === "thickness") node.physicalSpec = formatSpecLabel(nextSpec);
      syncBoundDimensions(doc, node.id, t.paramKey, nextSpec);
      affected.push(node.id);
    }
    return { ok: true, createdIds: [id], affectedIds: affected };
  }
  if (cmd.type === "spec.update_shared") {
    const shared = doc.sharedSpecs?.[cmd.varId];
    if (!shared) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u5171\u7528\u898F\u683C\u8B8A\u6578 ${cmd.varId}`, targetId: cmd.varId };
    const nextUnit = cmd.unit ?? shared.unit;
    if (!areUnitsCompatible(shared.unit, nextUnit)) {
      return { ok: false, code: "UNIT_MISMATCH", reason: `\u55AE\u4F4D\u4E0D\u76F8\u5BB9\uFF1A${shared.unit} \u8207 ${nextUnit}`, targetId: cmd.varId };
    }
    const candidate = {
      ...shared,
      name: cmd.name !== void 0 ? cmd.name.trim() || shared.name : shared.name,
      nominal: cmd.nominal !== void 0 ? cmd.nominal : shared.nominal,
      min: cmd.min !== void 0 ? cmd.min : shared.min,
      max: cmd.max !== void 0 ? cmd.max : shared.max,
      unit: nextUnit
    };
    const err = validateSpecRange(candidate);
    if (err) return { ok: false, code: "SPEC_RANGE_INVALID", reason: err, targetId: cmd.varId };
    const bound = [];
    for (const node of Object.values(doc.nodes)) {
      if (!node.specs) continue;
      for (const [paramKey, sp] of Object.entries(node.specs)) {
        if (sp.sharedVarId !== cmd.varId) continue;
        if (node.locked) {
          return { ok: false, code: "LOCKED", reason: `\u5171\u7528\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A\uFF0C\u5DF2\u4FDD\u7559\u539F\u503C`, targetId: node.id };
        }
        bound.push({ node, paramKey });
      }
    }
    doc.sharedSpecs[cmd.varId] = candidate;
    const affected = [];
    for (const { node, paramKey } of bound) {
      const prev = node.specs[paramKey];
      const updatedSpec = {
        ...prev,
        nominal: candidate.nominal,
        min: candidate.min,
        max: candidate.max,
        unit: candidate.unit,
        sharedVarId: cmd.varId,
        provenance: { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
      };
      node.specs[paramKey] = updatedSpec;
      if (node.type === "layer" && paramKey === "thickness") node.physicalSpec = formatSpecLabel(updatedSpec);
      syncBoundDimensions(doc, node.id, paramKey, updatedSpec);
      affected.push(node.id);
    }
    return { ok: true, affectedIds: affected };
  }
  if (cmd.type === "spec.bind_shared") {
    const node = doc.nodes[cmd.nodeId];
    const shared = doc.sharedSpecs?.[cmd.varId];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.nodeId}`, targetId: cmd.nodeId };
    if (!shared) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u5171\u7528\u898F\u683C\u8B8A\u6578 ${cmd.varId}`, targetId: cmd.varId };
    if (node.locked) return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A`, targetId: node.id };
    const existing = node.specs?.[cmd.paramKey];
    if (existing && !areUnitsCompatible(existing.unit, shared.unit)) {
      return { ok: false, code: "UNIT_MISMATCH", reason: `\u55AE\u4F4D\u4E0D\u76F8\u5BB9\uFF1A${existing.unit} \u8207 ${shared.unit}`, targetId: node.id };
    }
    const nextSpec = {
      nominal: shared.nominal,
      min: shared.min,
      max: shared.max,
      unit: shared.unit,
      sharedVarId: shared.id,
      measurement: existing?.measurement ? deepClone(existing.measurement) : void 0,
      measurements: existing?.measurements ? deepClone(existing.measurements) : void 0,
      provenance: { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
    };
    node.specs = { ...node.specs ?? {}, [cmd.paramKey]: nextSpec };
    if (node.type === "layer" && cmd.paramKey === "thickness") node.physicalSpec = formatSpecLabel(nextSpec);
    syncBoundDimensions(doc, node.id, cmd.paramKey, nextSpec);
    return { ok: true, affectedIds: [node.id] };
  }
  if (cmd.type === "spec.unbind_shared") {
    const node = doc.nodes[cmd.nodeId];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.nodeId}`, targetId: cmd.nodeId };
    const existing = node.specs?.[cmd.paramKey];
    if (!existing) return { ok: false, code: "NOT_FOUND", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u6C92\u6709 ${cmd.paramKey} \u898F\u683C`, targetId: node.id };
    node.specs[cmd.paramKey] = { ...deepClone(existing), sharedVarId: null };
    return { ok: true, affectedIds: [node.id] };
  }
  if (cmd.type === "artboard.sync_style") {
    const src = doc.artboards.find((a) => a.id === cmd.sourceArtboardId);
    if (!src) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u4F86\u6E90\u756B\u677F", targetId: cmd.sourceArtboardId };
    if (cmd.pubStyle) doc.pubStyle = cmd.pubStyle;
    const stylePatch = cmd.styleOverrides ?? src.styleOverrides;
    const affected = [];
    const warnings = [];
    for (const targetId of cmd.targetArtboardIds) {
      const target = doc.artboards.find((a) => a.id === targetId);
      if (!target) {
        warnings.push(`\u7565\u904E\u4E0D\u5B58\u5728\u7684\u756B\u677F ${targetId}`);
        continue;
      }
      if (stylePatch) {
        target.styleOverrides = { ...target.styleOverrides ?? {}, ...deepClone(stylePatch) };
      }
      affected.push(target.id);
      if (cmd.syncAnnotations && target.id !== src.id) {
        for (const nid of src.nodeIds) {
          const ann = doc.nodes[nid];
          if (!ann || ann.type !== "callout" && ann.type !== "dimension") continue;
          const srcTargetId = ann.targetNodeId;
          if (!srcTargetId || !doc.nodes[srcTargetId]) {
            warnings.push(`\u6A19\u8A3B\u300C${ann.name}\u300D\u672A\u7D81\u5B9A\u7269\u4EF6\uFF0C\u5DF2\u7565\u904E\u4F4D\u7F6E\u540C\u6B65`);
            continue;
          }
          const matchedTarget = findMatchingNode(doc, target.nodeIds, doc.nodes[srcTargetId]);
          if (!matchedTarget) {
            warnings.push(`\u756B\u677F\u300C${target.name}\u300D\u627E\u4E0D\u5230\u8207\u300C${doc.nodes[srcTargetId].name}\u300D\u5C0D\u61C9\u7684\u7D50\u69CB\uFF0C\u7565\u904E\u6A19\u8A3B\u4F4D\u7F6E\u540C\u6B65`);
            continue;
          }
          const srcB = getNodeBounds(doc.nodes[srcTargetId]);
          const dstB = getNodeBounds(matchedTarget);
          const matchedAnn = target.nodeIds.map((id) => doc.nodes[id]).find((n) => Boolean(n && n.type === ann.type && n.targetNodeId === matchedTarget.id));
          if (!matchedAnn) continue;
          if (ann.type === "callout" && matchedAnn.type === "callout") {
            matchedAnn.x = dstB.x + (ann.x - srcB.x);
            matchedAnn.y = dstB.y + (ann.y - srcB.y);
            matchedAnn.tx = dstB.x + (ann.tx - srcB.x);
            matchedAnn.ty = dstB.y + (ann.ty - srcB.y);
          } else if (ann.type === "dimension" && matchedAnn.type === "dimension") {
            matchedAnn.x1 = dstB.x + (ann.x1 - srcB.x);
            matchedAnn.y1 = dstB.y + (ann.y1 - srcB.y);
            matchedAnn.x2 = dstB.x + (ann.x2 - srcB.x);
            matchedAnn.y2 = dstB.y + (ann.y2 - srcB.y);
          }
        }
      }
    }
    return { ok: true, affectedIds: affected, warnings: warnings.length ? warnings : void 0 };
  }
  if (cmd.type === "module.insert") {
    const ab = getActiveArtboard(doc, cmd.artboardId);
    const cloned = cloneSubgraph(cmd.nodes, cmd.bindings ?? []);
    const bounds = cloned.nodes.map(getNodeBounds);
    const minX = bounds.length ? Math.min(...bounds.map((b) => b.x)) : 0;
    const minY = bounds.length ? Math.min(...bounds.map((b) => b.y)) : 0;
    const dx = cmd.x !== void 0 ? cmd.x - minX : 0;
    const dy = cmd.y !== void 0 ? cmd.y - minY : 0;
    const instanceId = nextUid("minst");
    const created = [];
    if (Object.values(doc.nodes).some((n) => n.moduleRef?.instanceId === instanceId) || cloned.bindings.some((b) => doc.bindings.some((old) => old.id === b.id))) {
      return { ok: false, code: "DUPLICATE_ID", reason: "\u6A21\u7D44\u6216\u4F9D\u9644\u8B58\u5225\u78BC\u91CD\u8907" };
    }
    cloned.nodes.forEach((copy, idx) => {
      if (dx || dy) copy = shiftNode(copy, dx, dy);
      if (cmd.mode === "pinned") {
        copy.moduleRef = {
          moduleId: cmd.moduleId,
          moduleName: cmd.moduleName,
          versionNum: cmd.versionNum,
          instanceId,
          slotKey: copy.moduleRef?.slotKey || copy.roleTag || `slot_${idx}`,
          overrides: {}
        };
      } else {
        delete copy.moduleRef;
      }
      if (!isNodeProtected(copy) && !(cmd.mode === "pinned" && provenance === "user_specified" && copy.provenance)) {
        copy.provenance = { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
      }
      doc.nodes[copy.id] = copy;
      ab.nodeIds.push(copy.id);
      created.push(copy.id);
    });
    doc.bindings.push(...cloned.bindings);
    return { ok: true, createdIds: created };
  }
  if (cmd.type === "module.set_override") {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId);
    if (!targets.length) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A21\u7D44\u5BE6\u4F8B ${cmd.instanceId}`, targetId: cmd.instanceId };
    for (const node of targets) {
      if (node.locked) return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A`, targetId: node.id };
      node.moduleRef.overrides = { ...node.moduleRef.overrides ?? {}, [cmd.paramKey]: cmd.value };
      applyParamToModuleNode(node, cmd.paramKey, cmd.value);
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id));
    return { ok: true, affectedIds: targets.map((n) => n.id) };
  }
  if (cmd.type === "module.clear_override") {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId);
    if (!targets.length) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A21\u7D44\u5BE6\u4F8B ${cmd.instanceId}`, targetId: cmd.instanceId };
    for (const node of targets) {
      if (node.moduleRef?.overrides) delete node.moduleRef.overrides[cmd.paramKey];
      if (cmd.defaultValue !== void 0) applyParamToModuleNode(node, cmd.paramKey, cmd.defaultValue);
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id));
    return { ok: true, affectedIds: targets.map((n) => n.id) };
  }
  if (cmd.type === "module.upgrade_instance") {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId);
    if (!targets.length) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A21\u7D44\u5BE6\u4F8B ${cmd.instanceId}`, targetId: cmd.instanceId };
    const effectiveOverrides = cmd.preservedOverrides ?? targets[0].moduleRef.overrides ?? {};
    for (const node of targets) {
      node.moduleRef.versionNum = cmd.targetVersionNum;
      node.moduleRef.overrides = { ...effectiveOverrides };
      for (const [k, v] of Object.entries(cmd.newDefaults)) {
        if (!(k in effectiveOverrides)) applyParamToModuleNode(node, k, v);
      }
      for (const [k, v] of Object.entries(effectiveOverrides)) {
        applyParamToModuleNode(node, k, v);
      }
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id));
    return { ok: true, affectedIds: targets.map((n) => n.id) };
  }
  return null;
}

// src/features/profile/commands/dimensionHandlers.ts
function ensureDimensionGroup(doc, id, name, color = "#2563eb", visible = true) {
  if (!doc.dimensionGroups) doc.dimensionGroups = [];
  const existing = doc.dimensionGroups.find((g) => g.id === id);
  if (existing) return existing;
  const grp = {
    id,
    name: name.trim() || id,
    visible,
    color,
    order: doc.dimensionGroups.length
  };
  doc.dimensionGroups.push(grp);
  return grp;
}
function refreshDimensionNodeLabel(doc, dim) {
  if (dim.manualLabelText) return;
  if (dim.status === "detached") {
    dim.label = formatDimensionLabel(dim, null);
    return;
  }
  if (dim.autoSync === false || !dim.targetNodeId || !dim.targetParam) return;
  const target = doc.nodes[dim.targetNodeId];
  if (!target) {
    dim.status = "detached";
    dim.statusReason = "\u627E\u4E0D\u5230\u7D81\u5B9A\u76EE\u6A19";
    dim.label = formatDimensionLabel(dim, null);
    return;
  }
  const resolved = resolveSpecForNodeParam(target, dim.targetParam, dim.featureKind);
  if (resolved.spec || resolved.fallbackText) {
    dim.status = "ok";
    dim.statusReason = void 0;
    dim.label = formatDimensionLabel(dim, resolved.spec, resolved.fallbackText);
  } else {
    dim.status = "missing_spec";
    dim.label = formatDimensionLabel(dim, null);
  }
}
function assignUniqueNumbersToClonedDimensions(doc, artboardId, clonedIds) {
  const ab = getActiveArtboard(doc, artboardId);
  const cloneSet = new Set(clonedIds);
  const existingNums = /* @__PURE__ */ new Set();
  for (const nid of ab.nodeIds) {
    if (cloneSet.has(nid)) continue;
    const n = doc.nodes[nid];
    if (n?.type === "dimension" && n.dimNumber) existingNums.add(n.dimNumber.trim());
  }
  for (const cid of clonedIds) {
    const n = doc.nodes[cid];
    if (!n || n.type !== "dimension" || !n.dimNumber) continue;
    if (existingNums.has(n.dimNumber.trim())) {
      const nextNum = allocateNextDimNumber(doc, ab.id, existingNums);
      n.dimNumber = nextNum;
      n.manualNumber = false;
      if (!n.manualLabelText) refreshDimensionNodeLabel(doc, n);
    } else {
      existingNums.add(n.dimNumber.trim());
    }
  }
}
function applyDimensionCommand(doc, cmd, provenance) {
  if (cmd.type === "dim_group.create") {
    if (!doc.dimensionGroups) doc.dimensionGroups = [];
    const id = cmd.id?.trim() || nextUid("dg");
    if (doc.dimensionGroups.some((g) => g.id === id)) {
      return { ok: false, code: "DUPLICATE_ID", reason: `\u6A19\u7DDA\u7FA4\u7D44 ${id} \u5DF2\u5B58\u5728`, targetId: id };
    }
    const name = cmd.name.trim();
    if (!name) return { ok: false, code: "INVALID_COMMAND", reason: "\u6A19\u7DDA\u7FA4\u7D44\u540D\u7A31\u4E0D\u53EF\u70BA\u7A7A\u767D" };
    const presetColor = DEFAULT_DIMENSION_GROUP_PRESETS[doc.dimensionGroups.length % DEFAULT_DIMENSION_GROUP_PRESETS.length]?.color ?? "#2563eb";
    doc.dimensionGroups.push({
      id,
      name,
      visible: cmd.visible !== false,
      color: cmd.color || presetColor,
      order: doc.dimensionGroups.length
    });
    return { ok: true, createdIds: [id] };
  }
  if (cmd.type === "dim_group.update") {
    const grp = (doc.dimensionGroups ?? []).find((g) => g.id === cmd.id);
    if (!grp) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A19\u7DDA\u7FA4\u7D44 ${cmd.id}`, targetId: cmd.id };
    if (cmd.name !== void 0 && cmd.name.trim()) grp.name = cmd.name.trim();
    if (cmd.color !== void 0) grp.color = cmd.color;
    if (cmd.visible !== void 0) grp.visible = cmd.visible;
    return { ok: true, affectedIds: [grp.id] };
  }
  if (cmd.type === "dim_group.delete") {
    const groups = doc.dimensionGroups ?? [];
    const idx = groups.findIndex((g) => g.id === cmd.id);
    if (idx < 0) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A19\u7DDA\u7FA4\u7D44 ${cmd.id}`, targetId: cmd.id };
    const reassign = cmd.reassignToGroupId ?? null;
    if (reassign && !groups.some((g) => g.id === reassign)) {
      return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u76EE\u6A19\u7FA4\u7D44 ${reassign}`, targetId: reassign };
    }
    groups.splice(idx, 1);
    const affected = [cmd.id];
    for (const node of Object.values(doc.nodes)) {
      if (node.type === "dimension" && node.dimGroupId === cmd.id) {
        node.dimGroupId = reassign;
        affected.push(node.id);
      }
    }
    return { ok: true, affectedIds: affected };
  }
  if (cmd.type === "dim_group.set_visibility") {
    const groups = doc.dimensionGroups ?? [];
    const affected = [];
    for (const [gid, vis] of Object.entries(cmd.visibility)) {
      const grp = groups.find((g) => g.id === gid);
      if (!grp) continue;
      grp.visible = Boolean(vis);
      affected.push(gid);
    }
    return { ok: true, affectedIds: affected };
  }
  if (cmd.type === "dim.assign_group") {
    if (cmd.dimGroupId && !(doc.dimensionGroups ?? []).some((g) => g.id === cmd.dimGroupId)) {
      return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6A19\u7DDA\u7FA4\u7D44 ${cmd.dimGroupId}`, targetId: cmd.dimGroupId };
    }
    const affected = [];
    for (const id of cmd.ids) {
      const n = doc.nodes[id];
      if (!n || n.type !== "dimension") continue;
      if (n.locked) return { ok: false, code: "LOCKED", reason: `\u6A19\u7DDA\u300C${n.name}\u300D\u5DF2\u9396\u5B9A`, targetId: n.id };
      n.dimGroupId = cmd.dimGroupId;
      affected.push(n.id);
    }
    return { ok: true, affectedIds: affected };
  }
  if (cmd.type === "dim.auto_generate") {
    const ab = getActiveArtboard(doc, cmd.artboardId);
    const preview = generateAutoDimensionCandidates(doc, {
      artboardId: ab.id,
      selectedIds: cmd.targetIds,
      includeMissingSpec: cmd.includeMissingSpec !== false
    });
    const keyFilter = cmd.candidateKeys ? new Set(cmd.candidateKeys) : null;
    const chosen = preview.candidates.filter(
      (c) => c.state !== "existing" && (!keyFilter || keyFilter.has(c.autoKey))
    );
    if (!chosen.length) {
      return { ok: true, createdIds: [], warnings: ["\u6C92\u6709\u9700\u8981\u65B0\u589E\u7684\u6A19\u7DDA\u5019\u9078\uFF08\u65E2\u6709\u6A19\u7DDA\u5DF2\u53BB\u91CD\u4FDD\u7559\uFF09"] };
    }
    const subCmds = buildAutoDimensionCommands(doc, chosen, {
      artboardId: ab.id,
      overrideSpecs: cmd.overrideSpecs,
      overrideGroupId: cmd.defaultGroupId
    });
    const createdIds = [];
    const affectedIds = [];
    for (const sub of subCmds) {
      if (sub.type === "dim_group.create") {
        ensureDimensionGroup(doc, sub.id || nextUid("dg"), sub.name, sub.color, sub.visible);
      } else if (sub.type === "spec.set" && sub.spec) {
        const target = doc.nodes[sub.nodeId];
        if (!target || target.locked) continue;
        const err = validateSpecRange(sub.spec);
        if (err) return { ok: false, code: "SPEC_RANGE_INVALID", reason: err, targetId: sub.nodeId };
        const prevSpec = target.specs?.[sub.paramKey];
        target.specs = {
          ...target.specs ?? {},
          [sub.paramKey]: {
            ...deepClone(sub.spec),
            measurement: prevSpec?.measurement ? deepClone(prevSpec.measurement) : void 0,
            measurements: prevSpec?.measurements ? deepClone(prevSpec.measurements) : void 0,
            provenance: { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
          }
        };
        affectedIds.push(target.id);
      } else if (sub.type === "node.add") {
        const node = deepClone(sub.node);
        node.provenance = { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
        doc.nodes[node.id] = node;
        ab.nodeIds.push(node.id);
        createdIds.push(node.id);
      }
    }
    return { ok: true, createdIds, affectedIds };
  }
  if (cmd.type === "spec.add_measurement") {
    const node = doc.nodes[cmd.nodeId];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.nodeId}`, targetId: cmd.nodeId };
    if (node.locked) return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A`, targetId: node.id };
    const spec = node.specs?.[cmd.paramKey];
    if (!spec) {
      return { ok: false, code: "NOT_FOUND", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5C1A\u672A\u8A2D\u5B9A ${cmd.paramKey} \u8A2D\u8A08\u898F\u683C\uFF0C\u7121\u6CD5\u639B\u8F09\u5BE6\u6E2C\u5C0D\u7167`, targetId: node.id };
    }
    const m = cmd.measurement;
    if (!Number.isFinite(m.value) || m.value <= 0) {
      return { ok: false, code: "SPEC_RANGE_INVALID", reason: "\u5916\u90E8\u5BE6\u6E2C\u6578\u503C\u5FC5\u9808\u70BA\u6709\u9650\u6B63\u6578", targetId: node.id };
    }
    const id = m.id?.trim() || nextUid("meas");
    const entry = {
      ...deepClone(m),
      id,
      calibrated: m.calibrated !== false,
      source: m.source.trim() || "\u5916\u90E8\u5BE6\u6E2C",
      location: m.location?.trim() || void 0,
      recordedAt: m.recordedAt ?? (/* @__PURE__ */ new Date()).toISOString()
    };
    spec.measurements = [...spec.measurements ?? [], entry];
    return { ok: true, createdIds: [id], affectedIds: [node.id] };
  }
  if (cmd.type === "spec.remove_measurement") {
    const node = doc.nodes[cmd.nodeId];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.nodeId}`, targetId: cmd.nodeId };
    if (node.locked) return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${node.name}\u300D\u5DF2\u9396\u5B9A`, targetId: node.id };
    const spec = node.specs?.[cmd.paramKey];
    if (!spec) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u898F\u683C ${cmd.paramKey}`, targetId: node.id };
    if (cmd.measurementId === `legacy_${node.id}_${cmd.paramKey}`) {
      delete spec.measurement;
      return { ok: true, affectedIds: [node.id] };
    }
    const before = spec.measurements?.length ?? 0;
    spec.measurements = (spec.measurements ?? []).filter((m) => m.id !== cmd.measurementId);
    if (spec.measurements.length === before) {
      return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u5BE6\u6E2C\u7D00\u9304 ${cmd.measurementId}`, targetId: cmd.measurementId };
    }
    return { ok: true, affectedIds: [node.id] };
  }
  return null;
}

// src/features/profile/commands/componentHandlers.ts
function applyComponentCommand(doc, cmd, provenance) {
  const ab = getActiveArtboard(doc);
  if (cmd.type === "component.save") {
    const valid = expandWithGroupDescendants(doc, cmd.ids);
    if (!valid.length) return { ok: false, code: "INVALID_COMMAND", reason: "\u8ACB\u5148\u9078\u53D6\u81F3\u5C11\u4E00\u500B\u7269\u4EF6\u518D\u5B58\u70BA\u500B\u4EBA\u5143\u4EF6" };
    const boxes = valid.filter((n) => n.type !== "group").map(getNodeBounds);
    const minX = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0;
    const minY = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0;
    const compId = nextUid("comp");
    const validIdSet = new Set(valid.map((n) => n.id));
    const internalBindings = extractInternalBindings(doc.bindings, validIdSet);
    const shifted = valid.map((n) => {
      const c = shiftNode(n, -minX, -minY);
      if (c.parentId && !validIdSet.has(c.parentId)) c.parentId = null;
      if (c.type === "group") c.childIds = c.childIds.filter((cid) => validIdSet.has(cid));
      if (c.type === "branch" && c.attachTrenchId && !validIdSet.has(c.attachTrenchId)) c.attachTrenchId = null;
      if (c.type === "callout" && c.targetNodeId && !validIdSet.has(c.targetNodeId)) c.targetNodeId = void 0;
      return c;
    });
    doc.components.push({
      id: compId,
      name: cmd.name.trim() || `\u6211\u7684\u5143\u4EF6 ${doc.components.length + 1}`,
      nodes: shifted,
      bindings: internalBindings
    });
    return { ok: true, createdIds: [compId] };
  }
  if (cmd.type === "component.insert") {
    const comp = doc.components.find((c) => c.id === cmd.componentId);
    if (!comp) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u7684\u500B\u4EBA\u5143\u4EF6" };
    const targetAb = getActiveArtboard(doc, cmd.artboardId);
    const ox = cmd.x ?? Math.round(targetAb.width * 0.35);
    const oy = cmd.y ?? Math.round(targetAb.height * 0.3);
    const cloned = cloneSubgraph(
      comp.nodes,
      comp.bindings ?? [],
      (orig) => shiftNode(orig, ox, oy),
      { source: provenance, note: `\u7531\u500B\u4EBA\u5143\u4EF6\u300C${comp.name}\u300D\u63D2\u5165` }
    );
    const created = [];
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy;
      targetAb.nodeIds.push(copy.id);
      created.push(copy.id);
    }
    doc.bindings.push(...cloned.bindings);
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created);
    return { ok: true, createdIds: created };
  }
  if (cmd.type === "component.delete") {
    const idx = doc.components.findIndex((c) => c.id === cmd.componentId);
    if (idx < 0) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u7684\u500B\u4EBA\u5143\u4EF6" };
    doc.components.splice(idx, 1);
    return { ok: true, affectedIds: [cmd.componentId] };
  }
  return null;
}

// src/features/profile/document/types.ts
var SPROFILE_SCHEMA_VERSION = "1.0.0";

// src/features/profile/document/validator.ts
function isObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function hasOnlyFiniteNumbers(obj, seen = /* @__PURE__ */ new Set()) {
  if (typeof obj === "number") return Number.isFinite(obj);
  if (typeof obj !== "object" || obj === null) return true;
  if (seen.has(obj)) return false;
  seen.add(obj);
  const values = Array.isArray(obj) ? obj : Object.values(obj);
  return values.every((v) => hasOnlyFiniteNumbers(v, seen));
}
function hasDangerousString(obj) {
  if (typeof obj === "string") {
    const lower = obj.trim().toLowerCase();
    return lower.startsWith("javascript:") || lower.includes("<script") || lower.startsWith("data:text/html");
  }
  if (typeof obj !== "object" || obj === null) return false;
  const values = Array.isArray(obj) ? obj : Object.values(obj);
  return values.some(hasDangerousString);
}
function hasBindingCycle(bindings) {
  const adj = /* @__PURE__ */ new Map();
  for (const b of bindings) {
    if (b.detached) continue;
    const list = adj.get(b.sourceId) ?? [];
    list.push(b.targetId);
    adj.set(b.sourceId, list);
  }
  const visited = /* @__PURE__ */ new Set();
  const stack = /* @__PURE__ */ new Set();
  const dfs = (id) => {
    if (stack.has(id)) return true;
    if (visited.has(id)) return false;
    visited.add(id);
    stack.add(id);
    for (const next of adj.get(id) ?? []) {
      if (dfs(next)) return true;
    }
    stack.delete(id);
    return false;
  };
  for (const key of adj.keys()) {
    if (dfs(key)) return true;
  }
  return false;
}
function parseMajorVersion(ver) {
  const m = /^(\d+)\.\d+\.\d+$/.exec(ver);
  return m ? Number(m[1]) : -1;
}
function validateDocument(raw) {
  const errors = [];
  const warnings = [];
  if (!isObject(raw)) return { ok: false, errors: ["\u6A94\u6848\u6839\u7BC0\u9EDE\u5FC5\u9808\u70BA JSON \u7269\u4EF6"], warnings };
  if (hasDangerousString(raw)) return { ok: false, errors: ["\u5075\u6E2C\u5230\u4E0D\u5B89\u5168\u7684\u8173\u672C\u6216\u5371\u96AA URL\uFF0C\u5DF2\u62D2\u7D55\u532F\u5165"], warnings };
  if (!hasOnlyFiniteNumbers(raw)) return { ok: false, errors: ["\u6A94\u6848\u5305\u542B NaN \u6216 Infinity \u975E\u6CD5\u6578\u503C"], warnings };
  if (raw.format === "profile-studio-demo-v1" || Array.isArray(raw.nodes) && isObject(raw.artboard)) {
    return convertLegacyDemoV1(raw);
  }
  const ver = typeof raw.schemaVersion === "string" ? raw.schemaVersion : "";
  const major = parseMajorVersion(ver);
  if (major < 1 || major > 1) {
    return { ok: false, errors: [`\u4E0D\u652F\u63F4\u7684 schemaVersion: "${ver || "\u672A\u6307\u5B9A"}"\uFF08\u76EE\u524D\u50C5\u652F\u63F4 1.x\uFF09`], warnings };
  }
  if (!Array.isArray(raw.artboards) || raw.artboards.length === 0) {
    errors.push("\u6587\u4EF6\u5FC5\u9808\u5305\u542B\u81F3\u5C11\u4E00\u500B\u756B\u677F (artboards)");
  }
  if (!isObject(raw.nodes)) {
    errors.push("\u6587\u4EF6\u7F3A\u5C11 nodes \u5B57\u5178");
  }
  if (errors.length) return { ok: false, errors, warnings };
  const doc = raw;
  const idSet = /* @__PURE__ */ new Set();
  for (const [key, node] of Object.entries(doc.nodes)) {
    if (!node || node.id !== key) errors.push(`\u7BC0\u9EDE\u9375\u540D\u8207 id \u4E0D\u4E00\u81F4: ${key}`);
    if (idSet.has(key)) errors.push(`\u91CD\u8907\u7684\u7BC0\u9EDE ID: ${key}`);
    idSet.add(key);
  }
  for (const ab of doc.artboards) {
    for (const nid of ab.nodeIds) {
      if (!doc.nodes[nid]) warnings.push(`\u756B\u677F ${ab.name} \u53C3\u7167\u4E86\u4E0D\u5B58\u5728\u7684\u7BC0\u9EDE ${nid}`);
    }
  }
  if (Array.isArray(doc.bindings) && hasBindingCycle(doc.bindings)) {
    errors.push("\u4F9D\u9644\u95DC\u4FC2\u8868 (bindings) \u5B58\u5728\u5FAA\u74B0\u5F15\u7528");
  }
  if (doc.processFlow && Array.isArray(doc.processFlow.steps)) {
    const stepIds = /* @__PURE__ */ new Set();
    for (const s of doc.processFlow.steps) {
      if (!s?.id || stepIds.has(s.id)) errors.push(`\u88FD\u7A0B\u7AD9\u9EDE ID \u91CD\u8907\u6216\u7121\u6548: ${s?.id ?? ""}`);
      stepIds.add(s?.id ?? "");
    }
  }
  if (errors.length) return { ok: false, errors, warnings };
  return { ok: true, errors, warnings, document: doc };
}
function convertLegacyDemoV1(raw) {
  const legacyNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const art = isObject(raw.artboard) ? raw.artboard : { w: 840, h: 520 };
  const nodes = {};
  const nodeIds = [];
  for (let i = 0; i < legacyNodes.length; i++) {
    const item = legacyNodes[i];
    if (!isObject(item) || typeof item.type !== "string") continue;
    const id = typeof item.id === "string" && !nodes[item.id] ? item.id : `legacy_${i + 1}`;
    const node = {
      ...item,
      id,
      name: typeof item.name === "string" ? item.name : `Legacy ${item.type}`,
      visible: item.visible !== false,
      locked: Boolean(item.locked),
      provenance: { source: "manual_trace", note: "\u5F9E\u820A\u7248 profile-studio-demo-v1 \u532F\u5165\u8F49\u63DB" }
    };
    nodes[id] = node;
    nodeIds.push(id);
  }
  const doc = {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: `doc_legacy_${Date.now().toString(36)}`,
    name: typeof raw.name === "string" ? raw.name : "Imported_Legacy_Profile",
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    pubStyle: "corporate",
    activeArtboardId: "ab_1",
    artboards: [
      {
        id: "ab_1",
        name: "Baseline (Imported)",
        subtitle: typeof raw.subtitle === "string" ? raw.subtitle : "\u5F9E\u820A\u7248\u539F\u578B\u6A94\u6848\u532F\u5165",
        width: typeof art.w === "number" && art.w > 100 ? art.w : 840,
        height: typeof art.h === "number" && art.h > 100 ? art.h : 520,
        scaleMode: "schematic",
        nodeIds
      }
    ],
    nodes,
    bindings: [],
    components: [],
    provenance: { source: "manual_trace", note: "Legacy profile-studio-demo-v1 \u8F49\u63DB" }
  };
  return {
    ok: true,
    errors: [],
    warnings: ["\u5DF2\u5C07\u820A\u7248 profile-studio-demo-v1 \u8F49\u63DB\u70BA *.sprofile v1.0.0\uFF08\u539F\u6A94\u7121\u4F9D\u9644\u95DC\u4FC2\u6B04\u4F4D\uFF0C\u5DF2\u7559\u7A7A\uFF09"],
    document: doc
  };
}

// src/features/profile/materials/catalog.ts
var MATERIALS = {
  n_sub: { id: "n_sub", name: "N\u207A Substrate", short: "N\u207A Sub", category: "semiconductor", corp: "#E2A44D", ieee: "#D99B38", cad: "#E8C589", mono: "#D1D5DB", hatch: "none", stroke: "#7A541C" },
  n_drift: { id: "n_drift", name: "N-Drift / Epi", short: "N-Drift", category: "semiconductor", corp: "#F6E7B4", ieee: "#F9F0C8", cad: "#FAF4DC", mono: "#F9FAFB", hatch: "none", stroke: "#9B8746" },
  csl: { id: "csl", name: "CSL (N-Type)", short: "CSL", category: "semiconductor", corp: "#F2C97D", ieee: "#F2CA74", cad: "#F5DCB0", mono: "#F3F4F6", hatch: "dots", stroke: "#996D24" },
  p_base: { id: "p_base", name: "P-Base / P-Body", short: "P-Base", category: "semiconductor", corp: "#7FB3D5", ieee: "#6EA8D6", cad: "#B5D4EA", mono: "#E5E7EB", hatch: "diagL", stroke: "#2C5E85" },
  p_shield: { id: "p_shield", name: "P\u207A Shielding", short: "P\u207A Shield", category: "semiconductor", corp: "#3A6FA5", ieee: "#2B5C94", cad: "#7FA3CA", mono: "#9CA3AF", hatch: "diagR", stroke: "#1B3B61", darkText: true },
  n_source: { id: "n_source", name: "N\u207A Source", short: "N\u207A Source", category: "semiconductor", corp: "#E68A5C", ieee: "#E07A48", cad: "#F0B697", mono: "#D1D5DB", hatch: "none", stroke: "#8C3F19" },
  oxide: { id: "oxide", name: "Gate / Field SiO\u2082", short: "SiO\u2082", category: "dielectric", corp: "#93C5BD", ieee: "#75B5AA", cad: "#C4E2DD", mono: "#F3F4F6", hatch: "fine", stroke: "#2E6A60" },
  poly_n: { id: "poly_n", name: "N\u207A Poly-Si", short: "N\u207A Poly", category: "metal", corp: "#D46A6A", ieee: "#CC5656", cad: "#E5A3A3", mono: "#D1D5DB", hatch: "cross", stroke: "#782626", darkText: true },
  poly_p: { id: "poly_p", name: "P\u207A Poly / FP", short: "P\u207A Poly", category: "metal", corp: "#8E9CC9", ieee: "#7A8BC2", cad: "#BDC6E3", mono: "#E5E7EB", hatch: "cross", stroke: "#3C4A7A", darkText: true },
  metal: { id: "metal", name: "Source Metal", short: "Metal", category: "metal", corp: "#B4BCC8", ieee: "#A7B0BE", cad: "#D4D9E1", mono: "#E5E7EB", hatch: "metal", stroke: "#4B5563" },
  gan_buf: { id: "gan_buf", name: "AlGaN/AlN Buffer", short: "Buffer", category: "compound", corp: "#6BB5E0", ieee: "#55A4D4", cad: "#A8D4EE", mono: "#E5E7EB", hatch: "horiz", stroke: "#256085" },
  gan_i: { id: "gan_i", name: "i-GaN Channel", short: "i-GaN", category: "compound", corp: "#B7DCF2", ieee: "#A8D3EE", cad: "#D9EDF9", mono: "#F9FAFB", hatch: "none", stroke: "#487C9C" },
  algan: { id: "algan", name: "Al\u2080.\u2082\u2083Ga\u2080.\u2087\u2087N", short: "AlGaN", category: "compound", corp: "#2F80B8", ieee: "#1F6DA3", cad: "#6CA9D4", mono: "#6B7280", hatch: "none", stroke: "#164566", darkText: true },
  p_gan: { id: "p_gan", name: "P-GaN Gate", short: "P-GaN", category: "compound", corp: "#225A8C", ieee: "#1A4973", cad: "#5987B0", mono: "#9CA3AF", hatch: "diagL", stroke: "#102F4C", darkText: true },
  sinx: { id: "sinx", name: "SiN\u2093 Passivation", short: "SiN\u2093", category: "dielectric", corp: "#46B3A5", ieee: "#349E90", cad: "#8FD6CD", mono: "#E5E7EB", hatch: "fine", stroke: "#1C635A" },
  si_sub: { id: "si_sub", name: "Si Substrate", short: "Si Sub", category: "semiconductor", corp: "#949AA3", ieee: "#848A94", cad: "#BEC2C9", mono: "#D1D5DB", hatch: "none", stroke: "#464B54" },
  etch_zone: { id: "etch_zone", name: "Ohmic Etch Zone", short: "Etch Zone", category: "compound", corp: "#E89258", ieee: "#DF7F3E", cad: "#F2BC97", mono: "#E5E7EB", hatch: "diagR", stroke: "#8F4514" }
};
var MATERIAL_LIST = Object.values(MATERIALS);

// src/features/profile/commands/aiSafety.ts
var lengths = /* @__PURE__ */ new Set(["x", "y", "w", "h", "tx", "ty", "x1", "y1", "x2", "y2", "labelX", "labelY", "radius", "oxideThick", "taper", "length", "originX", "originY", "entryW", "tipW"]);
var materials = /* @__PURE__ */ new Set(["mat", "oxideMat", "fillMat", "lowerFillMat"]);
var textFields = /* @__PURE__ */ new Set(["text", "label", "displayName", "dimNumber"]);
var flags = /* @__PURE__ */ new Set(["bottomEtch", "splitPoly", "showName", "manualLabelPos"]);
var specAliases = {
  h: ["depth", "height", "thickness"],
  w: ["width"],
  oxideThick: ["oxideThickness", "thickness", "tox"]
};
function validValue(k, v) {
  if (materials.has(k)) return typeof v === "string" && Object.hasOwn(MATERIALS, v);
  if (textFields.has(k)) return typeof v === "string" && v.length <= 512;
  if (flags.has(k)) return typeof v === "boolean";
  if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 1e6) return false;
  if (k === "fillHeightRatio") return v >= 0 && v <= 1;
  if (k === "angleDeg") return Math.abs(v) <= 360;
  if (["h", "w", "length", "entryW", "tipW"].includes(k)) return v > 0;
  if (["radius", "oxideThick"].includes(k)) return v >= 0;
  return lengths.has(k);
}
function validPoint(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const rec = v;
  return Object.keys(rec).every((k) => k === "x" || k === "y") && typeof rec.x === "number" && Number.isFinite(rec.x) && Math.abs(rec.x) <= 1e6 && typeof rec.y === "number" && Number.isFinite(rec.y) && Math.abs(rec.y) <= 1e6;
}
function validAnchor(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const rec = v;
  const allowed = /* @__PURE__ */ new Set(["x", "y", "inHandle", "outHandle", "smooth"]);
  if (!Object.keys(rec).every((k) => allowed.has(k))) return false;
  if (typeof rec.x !== "number" || !Number.isFinite(rec.x) || Math.abs(rec.x) > 1e6) return false;
  if (typeof rec.y !== "number" || !Number.isFinite(rec.y) || Math.abs(rec.y) > 1e6) return false;
  if (rec.smooth !== void 0 && typeof rec.smooth !== "boolean") return false;
  if (rec.inHandle !== void 0 && !validPoint(rec.inHandle)) return false;
  if (rec.outHandle !== void 0 && !validPoint(rec.outHandle)) return false;
  return true;
}
function checkAiPathAdd(n) {
  if (n.type !== "path") return "\u65B0\u7269\u4EF6\u7F3A\u5C11\u53C3\u6578\u6216\u542B\u672A\u6388\u6B0A\u6B04\u4F4D";
  const allowed = /* @__PURE__ */ new Set(["id", "type", "name", "visible", "locked", "provenance", "anchors", "closed", "mat", "strokeOnly", "label", "roleTag"]);
  if (Object.keys(n).some((k) => !allowed.has(k))) return "\u65B0\u7269\u4EF6\u7F3A\u5C11\u53C3\u6578\u6216\u542B\u672A\u6388\u6B0A\u6B04\u4F4D";
  if (!Array.isArray(n.anchors) || n.anchors.length < 2 || n.anchors.length > 256 || !n.anchors.every(validAnchor)) return "\u81EA\u7531\u8DEF\u5F91\u9700\u5305\u542B 2\u2013256 \u500B\u6709\u6548\u9328\u9EDE";
  if (typeof n.closed !== "boolean" || !validValue("mat", n.mat)) return "\u81EA\u7531\u8DEF\u5F91\u7F3A\u5C11\u9589\u5408\u8A2D\u5B9A\u6216\u6709\u6548\u6750\u6599";
  if (n.strokeOnly !== void 0 && typeof n.strokeOnly !== "boolean") return "\u7121\u6548\u7684\u7DDA\u689D\u6A21\u5F0F\u8A2D\u5B9A";
  if (n.label !== void 0 && (typeof n.label !== "string" || n.label.length > 512)) return "\u7121\u6548\u7684\u8DEF\u5F91\u6A19\u8A3B\u6587\u5B57";
  if (n.roleTag !== void 0 && (typeof n.roleTag !== "string" || n.roleTag.length > 80)) return "\u7121\u6548\u7684\u89D2\u8272\u6A19\u7C64";
}
function checkAiBoolean(doc, ab, cmd) {
  if (!["union", "subtract", "intersect", "exclude"].includes(cmd.op)) return "\u4E0D\u652F\u63F4\u7684\u5E03\u6797\u904B\u7B97\u985E\u578B";
  if (!Array.isArray(cmd.ids) || cmd.ids.length < 2 || cmd.ids.length > 32 || new Set(cmd.ids).size !== cmd.ids.length) return "\u5E03\u6797\u904B\u7B97\u9700\u6307\u5B9A 2\u201332 \u500B\u4E0D\u91CD\u8907\u7BC0\u9EDE";
  for (const id of cmd.ids) {
    const n = doc.nodes[id];
    if (!n || !ab.nodeIds.includes(id) || doc.artboards.some((a) => a !== ab && a.nodeIds.includes(id))) return "\u5E03\u6797\u76EE\u6A19\u4E0D\u5728\u76EE\u524D\u756B\u677F\u6216\u8DE8\u756B\u677F\u5171\u7528";
    if (n.locked || n.moduleRef || n.provenance?.lockedByUser || n.provenance?.source !== "ai_candidate") return "AI \u5E03\u6797\u904B\u7B97\u50C5\u9650\u64CD\u4F5C\u76EE\u524D\u756B\u677F\u4E2D\u672A\u9396\u5B9A\u7684 ai_candidate \u7269\u4EF6";
    if (doc.bindings.some((b) => !b.detached && (b.sourceId === id || b.targetId === id))) return "\u8ACB\u5148\u78BA\u8A8D\u7D50\u69CB\u4F9D\u9644\u518D\u9032\u884C\u5E03\u6797\u904B\u7B97";
  }
}
var required = {
  layer: "x y w h mat label",
  trench: "x y w h radius taper oxideThick bottomEtch splitPoly oxideMat fillMat lowerFillMat fillHeightRatio",
  implant: "x y w h radius mat label",
  callout: "x y tx ty text",
  dimension: "x1 x2 y1 y2 label"
};
function aiRestriction(doc, cmd) {
  const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId);
  if (!ab) return "\u8ACB\u78BA\u8A8D\u76EE\u524D\u756B\u677F";
  if (cmd.type === "node.update") {
    const n = doc.nodes[cmd.id];
    if (!n || !ab.nodeIds.includes(n.id) || doc.artboards.some((a) => a !== ab && a.nodeIds.includes(n.id))) return "\u76EE\u6A19\u4E0D\u5728\u76EE\u524D\u756B\u677F\u6216\u8DE8\u756B\u677F\u5171\u7528";
    if (n.locked || !cmd.patch || !Object.keys(cmd.patch).length) return "\u76EE\u6A19\u5DF2\u9396\u5B9A\u6216\u672A\u6307\u5B9A\u8B8A\u66F4";
    const ancestors = /* @__PURE__ */ new Set();
    let parent = n.parentId;
    while (parent) {
      const p = doc.nodes[parent];
      if (ancestors.has(parent) || !p || p.locked || p.provenance?.lockedByUser || !["ai_candidate", "synthetic_template"].includes(p.provenance?.source ?? "synthetic_template")) return "\u6240\u5C6C\u7FA4\u7D44\u5DF2\u9396\u5B9A\u6216\u7121\u6548";
      ancestors.add(parent);
      parent = p.parentId;
    }
    for (const [k, v] of Object.entries(cmd.patch)) {
      if (!Object.hasOwn(n, k) || typeof Reflect.get(n, k) !== typeof v || !validValue(k, v)) return "\u4E0D\u652F\u63F4\u6B64\u6B04\u4F4D\u3001\u578B\u5225\u6216\u6578\u503C";
      for (const key of [k, ...specAliases[k] ?? []]) {
        const spec = n.specs?.[key];
        if (spec?.sharedVarId) {
          const shared = Object.values(doc.nodes).filter((node) => Object.values(node.specs ?? {}).some((s) => s.sharedVarId === spec.sharedVarId));
          return "\u5171\u7528\u898F\u683C\u5F71\u97FF " + shared.map((node) => node.name + "(" + node.id + ")").join("\u3001") + "\uFF0C\u8ACB\u5148\u624B\u52D5\u89E3\u9664\u5F15\u7528";
        }
        if (spec) return "\u5DF2\u6709\u5DE5\u7A0B\u898F\u683C " + key + "\uFF0C\u8ACB\u5728\u898F\u683C\u9762\u677F\u78BA\u8A8D\u5F8C\u4FEE\u6539";
      }
      if (n.type === "layer" && k === "h" && n.physicalSpec) return "\u5DF2\u6709\u5DE5\u7A0B\u5C64\u539A\uFF0C\u8ACB\u5148\u78BA\u8A8D\u898F\u683C";
      if (n.type === "branch" && n.lockMode !== "free" && ["angleDeg", "length", "originX", "originY"].includes(k)) return "\u8ACB\u5148\u78BA\u8A8D\u5206\u652F\u9396\u5B9A\u6A21\u5F0F";
      if (k === "radius" && n.type === "trench" && n.stepped) return "\u968E\u68AF\u6E9D\u69FD\u66AB\u4E0D\u652F\u63F4\u6B64\u5713\u89D2";
      if (k === "radius" && n.type === "trench" && typeof v === "number" && v > Math.min((n.w - 2 * n.taper) * 0.48, n.h * 0.45)) {
        return "\u5E95\u89D2\u534A\u5F91\u8D85\u904E\u76EE\u524D\u6E9D\u69FD\u5E7E\u4F55\u4E0A\u9650\uFF0C\u8ACB\u7E2E\u5C0F\u534A\u5F91";
      }
      if (n.type === "dimension" && k === "label" && n.autoSync !== false && n.targetParam) return "\u5C3A\u5BF8\u6587\u5B57\u6703\u8DDF\u96A8\u5DE5\u7A0B\u503C\uFF0C\u8ACB\u5148\u89E3\u9664\u540C\u6B65";
      if (lengths.has(k) && (doc.bindings.some((b) => !b.detached && [b.sourceId, b.targetId].includes(n.id)) || n.type === "branch" && n.attachTrenchId || Object.values(doc.nodes).some((child) => child.type === "branch" && child.attachTrenchId === n.id))) {
        return "\u8ACB\u5148\u78BA\u8A8D\u7D50\u69CB\u4F9D\u9644\uFF0C\u907F\u514D\u55AE\u7368\u79FB\u52D5\u9020\u6210\u932F\u4F4D";
      }
    }
    return;
  }
  if (cmd.type === "node.add") {
    const n = cmd.node;
    if (!n || typeof n.id !== "string" || !n.id || n.id in Object.prototype || typeof n.name !== "string" || n.locked !== false || typeof n.visible !== "boolean" || cmd.artboardId !== void 0 && cmd.artboardId !== ab.id) return "\u53EA\u5141\u8A31\u5728\u76EE\u524D\u756B\u677F\u65B0\u589E\u53EF\u7DE8\u8F2F\u7684\u7D50\u69CB\u6216\u6A19\u8A3B";
    if (n.type === "path") return checkAiPathAdd(n);
    if (!Object.hasOwn(required, n.type)) return "\u53EA\u5141\u8A31\u5728\u76EE\u524D\u756B\u677F\u65B0\u589E\u53EF\u7DE8\u8F2F\u7684\u7D50\u69CB\u6216\u6A19\u8A3B";
    const fields = required[n.type].split(" ");
    const extraDimKeys = n.type === "dimension" ? ["targetNodeId", "secondaryTargetNodeId", "targetParam", "featureKind", "location", "autoSync", "dimNumber", "dimGroupId", "labelX", "labelY", "displayName", "showName", "precision", "status", "statusReason", "autoKey"] : [];
    if (fields.some((k) => !validValue(k, Reflect.get(n, k))) || Object.keys(n).some((k) => !fields.includes(k) && !extraDimKeys.includes(k) && !["id", "type", "name", "visible", "locked", "thin", "provenance", "roleTag"].includes(k)) || n.type === "layer" && typeof n.thin !== "boolean") return "\u65B0\u7269\u4EF6\u7F3A\u5C11\u53C3\u6578\u6216\u542B\u672A\u6388\u6B0A\u6B04\u4F4D";
    return;
  }
  if (cmd.type === "node.boolean") return checkAiBoolean(doc, ab, cmd);
  if (cmd.type === "trench.remove_film_region") {
    const n = doc.nodes[cmd.id];
    if (!n || n.type !== "trench" || !ab.nodeIds.includes(n.id) || doc.artboards.some((a) => a !== ab && a.nodeIds.includes(n.id))) return "\u76EE\u6A19\u6E9D\u69FD\u4E0D\u5728\u76EE\u524D\u756B\u677F";
    if (n.locked || n.provenance?.lockedByUser || n.provenance?.source !== "ai_candidate") return "AI \u50C5\u53EF\u8ABF\u6574 ai_candidate \u6E9D\u69FD\u5E95\u819C";
    if (!["bottom", "restore_bottom"].includes(cmd.region)) return "\u4E0D\u652F\u63F4\u7684\u53BB\u819C\u5340\u57DF";
    return;
  }
  if (cmd.type === "doc.create_artboard") {
    if (typeof cmd.name !== "string" || !cmd.name.trim() || cmd.name.length > 120 || doc.artboards.length >= 20) return "\u7121\u6548\u7684\u756B\u677F\u540D\u7A31\u6216\u8D85\u904E 20 \u5F35\u4E0A\u9650";
    if (cmd.copyFromId !== void 0 && !doc.artboards.some((a) => a.id === cmd.copyFromId)) return "\u627E\u4E0D\u5230\u8981\u8907\u88FD\u7684\u4F86\u6E90\u756B\u677F";
    if (cmd.scaleMode !== void 0 && !["schematic", "calibrated", "engineering_schematic"].includes(cmd.scaleMode)) return "\u7121\u6548\u7684\u6BD4\u4F8B\u6A21\u5F0F";
    return;
  }
  if (cmd.type === "spec.set") {
    const n = doc.nodes[cmd.nodeId];
    const s = cmd.spec;
    if (!n || !ab.nodeIds.includes(n.id) || n.locked || n.parentId || n.specs?.[cmd.paramKey] || n.type === "layer" && n.physicalSpec && cmd.paramKey === "thickness" || doc.artboards.some((a) => a !== ab && a.nodeIds.includes(n.id)) || !["depth", "width", "height", "thickness", "oxideThick", "length", "radius"].includes(cmd.paramKey) || !s || !["nm", "um", "A"].includes(s.unit) || Object.keys(s).some((k) => !["unit", "nominal", "min", "max"].includes(k)) || Object.values(doc.nodes).some((d) => d.type === "dimension" && d.targetNodeId === n.id && d.targetParam === cmd.paramKey)) return "\u53EA\u5141\u8A31\u65B0\u589E\u672A\u7D81\u5B9A\u7684\u9577\u5EA6\u898F\u683C";
    return;
  }
  if (cmd.type === "module.insert") {
    if (cmd.artboardId !== void 0 && cmd.artboardId !== ab.id || cmd.mode !== "pinned" || !Array.isArray(cmd.nodes) || !cmd.nodes.length || new Set(cmd.nodes.map((n) => n.id)).size !== cmd.nodes.length || !Number.isSafeInteger(cmd.versionNum) || cmd.versionNum <= 0) return "\u8ACB\u9078\u53D6\u76EE\u524D\u756B\u677F\u53EF\u7528\u7684\u56FA\u5B9A\u7248\u6A21\u7D44";
    return;
  }
  if (cmd.type === "artboard.sync_style") {
    const values = Object.entries(cmd.styleOverrides ?? {});
    if (cmd.sourceArtboardId !== ab.id || cmd.targetArtboardIds.length !== 1 || cmd.targetArtboardIds[0] !== ab.id || cmd.syncAnnotations || cmd.pubStyle || !values.length || !values.every(([k, v]) => k === "showLegend" ? typeof v === "boolean" : typeof v === "number" && (k === "fontSize" && v >= 6 && v <= 72 || k === "strokeWidth" && v >= 0.1 && v <= 10))) return "\u53EA\u5141\u8A31\u4FEE\u6539\u76EE\u524D\u756B\u677F\u5B57\u7D1A\u3001\u7DDA\u5BEC\u548C\u5716\u4F8B";
    return;
  }
  if (cmd.type === "dim_group.create") {
    if (typeof cmd.name !== "string" || !cmd.name.trim() || cmd.name.length > 60) return "\u6A19\u7DDA\u7FA4\u7D44\u540D\u7A31\u7121\u6548";
    return;
  }
  if (cmd.type === "dim.auto_generate") {
    if (cmd.artboardId !== void 0 && cmd.artboardId !== ab.id) return "AI \u50C5\u53EF\u70BA\u76EE\u524D\u756B\u677F\u63D0\u51FA\u81EA\u52D5\u6A19\u7DDA\u5019\u9078";
    if (cmd.overrideSpecs && Object.keys(cmd.overrideSpecs).length > 0) return "AI \u81EA\u52D5\u6A19\u7DDA\u4E0D\u53EF\u76F4\u63A5\u8986\u5BEB\u5DE5\u7A0B\u898F\u683C\u503C";
    return;
  }
  return "\u5019\u9078\u4E0D\u5141\u8A31\u6B64\u547D\u4EE4\uFF0C\u8ACB\u5728\u7DE8\u8F2F\u5668\u4E2D\u624B\u52D5\u64CD\u4F5C";
}
function validateAiResult(doc) {
  const result = validateDocument(doc);
  if (!result.ok || result.warnings.length) return { ok: false, code: "INVALID_COMMAND", reason: [...result.errors, ...result.warnings].join("\uFF1B") };
  const exists = (id) => Object.hasOwn(doc.nodes, id);
  for (const n of Object.values(doc.nodes)) {
    const geometry = validateNodeGeometry(n);
    if (!geometry.ok) return geometry;
    if (n.parentId && !exists(n.parentId) || n.type === "group" && !n.childIds.every(exists) || n.type === "branch" && n.attachTrenchId && !exists(n.attachTrenchId) || (n.type === "callout" || n.type === "dimension") && n.targetNodeId && !exists(n.targetNodeId) || Object.values(n.specs ?? {}).some((s) => s.sharedVarId && !doc.sharedSpecs?.[s.sharedVarId])) {
      return { ok: false, code: "INVALID_COMMAND", reason: "\u7269\u4EF6\u4F9D\u9644\u6216\u5171\u7528\u898F\u683C\u5DF2\u5931\u6548", targetId: n.id };
    }
  }
  if (doc.bindings.some((b) => !b.detached && (!exists(b.sourceId) || !exists(b.targetId)))) {
    return { ok: false, code: "INVALID_COMMAND", reason: "\u7D50\u69CB\u4F9D\u9644\u5DF2\u5931\u6548" };
  }
}

// src/features/profile/process/reimportApply.ts
function normalizeSpecUnit(raw) {
  if (!raw) return null;
  const t = raw.trim();
  if (!t) return null;
  const lower = t.toLowerCase();
  if (lower === "nm") return "nm";
  if (lower === "um" || t === "\u03BCm" || t === "\xB5m") return "um";
  if (lower === "a" || t === "\xC5" || lower === "angstrom") return "A";
  if (lower === "deg" || t === "\xB0") return "deg";
  if (lower === "ratio" || t === "%") return "ratio";
  return null;
}
function extractNumericParam(rawParams) {
  if (!rawParams) return null;
  const v = rawParams.value;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function resolveOptionalString(existing, incoming) {
  if (incoming === void 0) return { next: existing, cleared: false, changed: false };
  const trimmed = incoming === null ? "" : incoming.trim();
  if (trimmed === "") return { next: void 0, cleared: Boolean(existing), changed: Boolean(existing) };
  return { next: trimmed, cleared: false, changed: (existing ?? "") !== trimmed };
}
function computeMatchedPatchAndChanges(found, row, newOrder) {
  const changeDetails = [];
  let hasEngineeringChange = false;
  if (found.stepCode !== row.stepCode) {
    changeDetails.push({ field: "stepCode", kind: "changed", label: `\u7AD9\u865F ${found.stepCode} \u2192 ${row.stepCode}`, before: found.stepCode, after: row.stepCode });
  }
  if (found.name !== row.name) {
    changeDetails.push({ field: "name", kind: "changed", label: `\u7AD9\u540D\u300C${found.name}\u300D\u2192\u300C${row.name}\u300D`, before: found.name, after: row.name });
  }
  const cat = resolveOptionalString(found.category, row.category);
  if (cat.changed) {
    changeDetails.push({ field: "category", kind: cat.cleared ? "cleared" : "changed", label: cat.cleared ? `\u5206\u985E\u6E05\u9664\uFF08\u539F ${found.category}\uFF09` : `\u5206\u985E ${found.category || "\u7121"} \u2192 ${cat.next}`, before: found.category, after: cat.next });
  }
  let nextKeyStep = found.keyStep;
  if (row.keyStep !== void 0 && Boolean(found.keyStep) !== Boolean(row.keyStep)) {
    nextKeyStep = row.keyStep;
    changeDetails.push({ field: "keyStep", kind: "changed", label: row.keyStep ? "\u95DC\u9375\u7AD9\u6A19\u793A\uFF1A\u5426 \u2192 \u662F" : "\u95DC\u9375\u7AD9\u6A19\u793A\uFF1A\u662F \u2192 \u5426", before: String(Boolean(found.keyStep)), after: String(Boolean(row.keyStep)) });
  }
  const sheet = resolveOptionalString(found.sourceSheet, row.sourceSheet);
  if (sheet.changed && found.sourceSheet !== void 0) {
    changeDetails.push({ field: "sourceSheet", kind: sheet.cleared ? "cleared" : "changed", label: sheet.cleared ? `\u5DE5\u4F5C\u8868\u4F86\u6E90\u6E05\u9664\uFF08\u539F ${found.sourceSheet}\uFF09` : `\u5DE5\u4F5C\u8868 ${found.sourceSheet} \u2192 ${sheet.next}`, before: found.sourceSheet, after: sheet.next });
  }
  const note = resolveOptionalString(found.sourceNote, row.sourceNote);
  if (note.changed) {
    changeDetails.push({ field: "sourceNote", kind: note.cleared ? "cleared" : "changed", label: note.cleared ? `\u5099\u8A3B\u6E05\u9664\uFF08\u539F\u300C${found.sourceNote}\u300D\uFF09` : "\u5099\u8A3B\u66F4\u65B0", before: found.sourceNote, after: note.next });
  }
  const sk = resolveOptionalString(found.sourceKey, row.sourceKey);
  if (sk.changed && found.sourceKey && row.sourceKey) {
    changeDetails.push({ field: "sourceKey", kind: "changed", label: `\u4F86\u6E90\u8B58\u5225 ${found.sourceKey} \u2192 ${sk.next}`, before: found.sourceKey, after: sk.next });
  }
  const nextParams = row.rawParams === void 0 ? found.rawParams : row.rawParams === null ? void 0 : deepClone(row.rawParams);
  const unitRes = resolveOptionalString(found.rawUnit, row.rawUnit);
  const paramsChanged = row.rawParams !== void 0 && JSON.stringify(found.rawParams ?? null) !== JSON.stringify(nextParams ?? null);
  const unitChanged = unitRes.changed;
  if (paramsChanged || unitChanged) {
    const oldNum = extractNumericParam(found.rawParams);
    const newNum = extractNumericParam(nextParams);
    const oldUnitNorm = normalizeSpecUnit(found.rawUnit);
    const newUnitNorm = normalizeSpecUnit(unitRes.next);
    const oldDisp = oldNum !== null ? `${formatPreciseNumber(oldNum)}${found.rawUnit ? " " + found.rawUnit : ""}` : found.rawUnit ?? "\u7121";
    const newDisp = newNum !== null ? `${formatPreciseNumber(newNum)}${unitRes.next ? " " + unitRes.next : ""}` : unitRes.next ?? "\u7121";
    if (oldNum !== null && newNum !== null && oldUnitNorm && newUnitNorm && areUnitsCompatible(oldUnitNorm, newUnitNorm)) {
      const oldInNew = convertUnitValue(oldNum, oldUnitNorm, newUnitNorm);
      const scale = Math.max(1, Math.abs(oldInNew), Math.abs(newNum));
      if (Math.abs(oldInNew - newNum) <= 1e-9 * scale) {
        changeDetails.push({ field: "rawUnit", kind: "unit_display_only", label: `\u8868\u793A\u55AE\u4F4D\u8B8A\u66F4 ${oldDisp} \u2192 ${newDisp}\uFF08\u7B49\u6548\u5DE5\u7A0B\u503C\u4E0D\u8B8A\uFF09`, before: oldDisp, after: newDisp });
      } else {
        hasEngineeringChange = true;
        const oldInNm = oldUnitNorm === "nm" || oldUnitNorm === "um" || oldUnitNorm === "A" ? convertUnitValue(oldNum, oldUnitNorm, "nm") : null;
        const newInNm = newUnitNorm === "nm" || newUnitNorm === "um" || newUnitNorm === "A" ? convertUnitValue(newNum, newUnitNorm, "nm") : null;
        const equivNote = oldInNm !== null && newInNm !== null && oldUnitNorm !== newUnitNorm ? `\uFF0C\u7B49\u6548 ${formatPreciseNumber(oldInNm)} nm \u2192 ${formatPreciseNumber(newInNm)} nm` : "";
        changeDetails.push({ field: "engineeringValue", kind: "engineering_value", label: `\u5DE5\u7A0B\u503C\u8B8A\u66F4 ${oldDisp} \u2192 ${newDisp}${equivNote}`, before: oldDisp, after: newDisp });
      }
    } else {
      if (unitChanged) {
        hasEngineeringChange = true;
        changeDetails.push({ field: "rawUnit", kind: unitRes.cleared ? "cleared" : "changed", label: unitRes.cleared ? `\u55AE\u4F4D\u6E05\u9664\uFF08\u539F ${found.rawUnit}\uFF09` : `\u55AE\u4F4D\u8B8A\u66F4 ${found.rawUnit || "\u7121"} \u2192 ${unitRes.next}`, before: found.rawUnit, after: unitRes.next });
      }
      if (paramsChanged) {
        hasEngineeringChange = true;
        changeDetails.push({ field: "rawParams", kind: nextParams === void 0 ? "cleared" : "changed", label: nextParams === void 0 ? "\u53C3\u6578\u5DF2\u6E05\u9664" : `\u53C3\u6578\u66F4\u65B0\uFF08${oldDisp} \u2192 ${newDisp}\uFF09`, before: oldDisp, after: newDisp });
      }
    }
  }
  return {
    nextPatch: {
      stepCode: row.stepCode,
      name: row.name,
      order: newOrder,
      sourceKey: sk.next,
      category: cat.next,
      keyStep: nextKeyStep,
      sourceRow: row.sourceRow !== void 0 ? row.sourceRow : found.sourceRow,
      sourceSheet: sheet.next,
      rawParams: nextParams,
      rawUnit: unitRes.next,
      sourceNote: note.next
    },
    changeDetails,
    hasEngineeringChange
  };
}
function applyReimportDiffToFlow(flow, doc, diff, policy, defaultMode = "pending") {
  const secId = flow.activeSectionId;
  const createdIds = [];
  const affectedIds = [];
  const nextSteps = [];
  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  for (const m of diff.matched) {
    const prev = byId.get(m.existingId);
    const p = m.nextPatch;
    Object.assign(prev, {
      stepCode: p.stepCode,
      name: p.name,
      order: p.order,
      sourceKey: p.sourceKey,
      category: p.category,
      keyStep: p.keyStep,
      sourceRow: p.sourceRow,
      sourceSheet: p.sourceSheet,
      rawParams: p.rawParams ? deepClone(p.rawParams) : void 0,
      rawUnit: p.rawUnit,
      sourceNote: p.sourceNote
    });
    nextSteps.push(prev);
    affectedIds.push(prev.id);
  }
  for (const a of [...diff.added, ...diff.pendingPairing]) {
    const id = nextUid("stp");
    nextSteps.push({
      id,
      sourceKey: a.incoming.sourceKey ?? void 0,
      stepCode: a.incoming.stepCode,
      name: a.incoming.name,
      order: a.newOrder,
      category: a.incoming.category ?? void 0,
      keyStep: a.incoming.keyStep,
      sourceRow: a.incoming.sourceRow,
      sourceSheet: a.incoming.sourceSheet ?? void 0,
      rawParams: a.incoming.rawParams ? deepClone(a.incoming.rawParams) : void 0,
      rawUnit: a.incoming.rawUnit ?? void 0,
      sourceNote: a.incoming.sourceNote ?? void 0,
      sections: { [secId]: { sectionId: secId, mode: defaultMode, syncState: defaultMode === "pending" ? "pending" : "synced" } }
    });
    createdIds.push(id);
  }
  const extraWarnings = [...diff.warnings];
  if (policy === "keep" && diff.removed.length > 0) {
    let tailOrder = nextSteps.length + 1;
    for (const r of diff.removed) {
      r.existing.order = tailOrder++;
      nextSteps.push(r.existing);
    }
    extraWarnings.push(`\u5DF2\u4FDD\u7559 ${diff.removed.length} \u500B\u672A\u5339\u914D\u65E2\u6709\u7AD9\u9EDE\uFF08\u79FB\u81F3\u6D41\u7A0B\u5C3E\u7AEF\uFF09`);
  } else if (policy === "remove" && diff.removed.length > 0) {
    const removedIdSet = new Set(diff.removed.map((r) => r.existing.id));
    for (const v of flow.variants) {
      for (const rid of removedIdSet) delete v.stepOverrides[rid];
    }
    const affectedChecks = (doc.designChecks ?? []).filter(
      (c) => c.stepId && removedIdSet.has(c.stepId) || c.terms.some((t) => t.ref.stepId && removedIdSet.has(t.ref.stepId))
    );
    if (affectedChecks.length > 0) extraWarnings.push(`\u5DF2\u79FB\u9664 ${diff.removed.length} \u500B\u7AD9\u9EDE\uFF1B\u6709 ${affectedChecks.length} \u9805\u898F\u683C\u898F\u5247\u5F15\u7528\u5DF2\u79FB\u9664\u7AD9\u9EDE\uFF0C\u8ACB\u6838\u5C0D\u66F4\u65B0`);
  }
  nextSteps.sort((a, b) => a.order - b.order);
  nextSteps.forEach((s, i) => {
    s.order = i + 1;
  });
  flow.steps = nextSteps;
  if (flow.activeStepId !== "final" && !flow.steps.some((s) => s.id === flow.activeStepId)) {
    flow.activeStepId = flow.steps[0]?.id ?? "final";
  }
  return { createdIds, affectedIds, warnings: extraWarnings };
}

// src/features/profile/process/reimportDiff.ts
function stepHasMeasurements(step) {
  for (const sec of Object.values(step.sections ?? {})) {
    for (const node of Object.values(sec.checkpoint?.nodes ?? {})) {
      for (const sp of Object.values(node.specs ?? {})) {
        if (sp.measurement || sp.measurements && sp.measurements.length > 0) return true;
      }
    }
  }
  return false;
}
function inspectRemovedStep(step, doc, ambiguousCandidate = false) {
  const workSummary = [];
  let hasDrawingWork = false;
  for (const sec of Object.values(step.sections ?? {})) {
    if (sec.mode === "checkpoint" || sec.mode === "manual_override" || sec.mode === "delta_commands" && (sec.commands?.length ?? 0) > 0) {
      hasDrawingWork = true;
      if (sec.mode === "manual_override") workSummary.push("\u4EBA\u5DE5\u8986\u5BEB\u5716\u9762");
      else if (sec.mode === "checkpoint") workSummary.push("\u7368\u7ACB\u57FA\u6E96\u5716\u9762");
      else workSummary.push(`\u5E7E\u4F55\u8B8A\u66F4 (${sec.commands?.length ?? 0} \u9805)`);
    }
  }
  const hasVariantOverrides = Boolean(
    doc?.processFlow?.variants.some((v) => Boolean(v.stepOverrides?.[step.id] && Object.keys(v.stepOverrides[step.id]).length > 0))
  );
  if (hasVariantOverrides) workSummary.push("\u5BE6\u9A57\u65B9\u6848\u8B8A\u9AD4\u8986\u5BEB");
  const hasDesignChecks = Boolean(
    doc?.designChecks?.some(
      (r) => r.stepId === step.id || r.terms.some((t) => t.ref.stepId === step.id)
    )
  );
  if (hasDesignChecks) workSummary.push("\u8DE8\u5C64\u898F\u683C\u6AA2\u67E5\u5F15\u7528");
  const hasMeasurements = stepHasMeasurements(step);
  if (hasMeasurements) workSummary.push("\u5916\u90E8\u5BE6\u6E2C\u7D00\u9304");
  return {
    existing: step,
    hasDrawingWork,
    hasDesignChecks,
    hasVariantOverrides,
    hasMeasurements,
    ambiguousCandidate,
    workSummary: [...new Set(workSummary)]
  };
}
function previewReimportSteps(existingSteps, incomingRows, doc, manualPairings) {
  const matched = [];
  const added = [];
  const pendingPairing = [];
  const warnings = [];
  const usedExisting = /* @__PURE__ */ new Set();
  const assignedIncoming = /* @__PURE__ */ new Map();
  const ambiguousExistingIds = /* @__PURE__ */ new Set();
  const existingById = new Map(existingSteps.map((s) => [s.id, s]));
  if (manualPairings) {
    for (const [idxStr, existingId] of Object.entries(manualPairings)) {
      const idx = Number(idxStr);
      const ex = existingById.get(existingId);
      if (Number.isInteger(idx) && idx >= 0 && idx < incomingRows.length && ex && !usedExisting.has(ex.id)) {
        assignedIncoming.set(idx, ex);
        usedExisting.add(ex.id);
      }
    }
  }
  const exBySourceKey = /* @__PURE__ */ new Map();
  const inBySourceKey = /* @__PURE__ */ new Map();
  for (const s of existingSteps) {
    if (usedExisting.has(s.id) || !s.sourceKey) continue;
    const arr = exBySourceKey.get(s.sourceKey) ?? [];
    arr.push(s);
    exBySourceKey.set(s.sourceKey, arr);
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx) || !row.sourceKey) return;
    const arr = inBySourceKey.get(row.sourceKey) ?? [];
    arr.push(idx);
    inBySourceKey.set(row.sourceKey, arr);
  });
  const collidedSourceKeys = /* @__PURE__ */ new Set();
  for (const [sk, inIdxs] of inBySourceKey.entries()) {
    const exList = (exBySourceKey.get(sk) ?? []).filter((e) => !usedExisting.has(e.id));
    if (exList.length === 1 && inIdxs.length === 1) {
      assignedIncoming.set(inIdxs[0], exList[0]);
      usedExisting.add(exList[0].id);
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      collidedSourceKeys.add(sk);
      warnings.push(`\u4F86\u6E90\u8B58\u5225\u78BC\u300C${sk}\u300D\u767C\u751F\u78B0\u649E\uFF08\u65E2\u6709 ${exList.length} \u7B46\u3001\u532F\u5165 ${inIdxs.length} \u7B46\uFF09\uFF0C\u62D2\u7D55\u6309\u9806\u5E8F\u731C\u914D\uFF0C\u6539\u4EE5\u7AD9\u865F\uFF0B\u7AD9\u540D\u6D88\u6B67`);
    }
  }
  const exByCodeName = /* @__PURE__ */ new Map();
  const inByCodeName = /* @__PURE__ */ new Map();
  for (const s of existingSteps) {
    if (usedExisting.has(s.id)) continue;
    const ck = `${s.stepCode}::${s.name}`;
    const arr = exByCodeName.get(ck) ?? [];
    arr.push(s);
    exByCodeName.set(ck, arr);
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx)) return;
    const ck = `${row.stepCode}::${row.name}`;
    const arr = inByCodeName.get(ck) ?? [];
    arr.push(idx);
    inByCodeName.set(ck, arr);
  });
  const pendingIncomingSet = /* @__PURE__ */ new Set();
  for (const [ck, inIdxs] of inByCodeName.entries()) {
    const exList = (exByCodeName.get(ck) ?? []).filter((e) => !usedExisting.has(e.id));
    if (exList.length === 1 && inIdxs.length === 1) {
      assignedIncoming.set(inIdxs[0], exList[0]);
      usedExisting.add(exList[0].id);
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      const candidateIds = exList.map((e) => e.id);
      candidateIds.forEach((id) => ambiguousExistingIds.add(id));
      for (const idx of inIdxs) {
        const row = incomingRows[idx];
        pendingIncomingSet.add(idx);
        pendingPairing.push({
          incomingIndex: idx,
          incoming: row,
          newOrder: idx + 1,
          candidateExistingIds: candidateIds,
          reason: `\u300C${row.stepCode} ${row.name}\u300D\u7121\u552F\u4E00\u5916\u90E8\u8B58\u5225\u78BC\u4E14\u5B58\u5728\u591A\u7B46\u540C\u540D\u540C\u78BC\u5019\u9078\uFF08\u65E2\u6709 ${exList.length} \u7B46\u3001\u532F\u5165 ${inIdxs.length} \u7B46\uFF09\uFF0C\u4E0D\u53EF\u6309\u9806\u5E8F\u731C\u914D\uFF0C\u5DF2\u5217\u70BA\u5F85\u914D\u5C0D\u4E26\u4FDD\u8B77\u65E2\u6709\u7AD9\u9EDE`
        });
      }
      warnings.push(`\u7AD9\u9EDE\u300C${incomingRows[inIdxs[0]].stepCode} ${incomingRows[inIdxs[0]].name}\u300D\u5B58\u5728\u591A\u7B46\u540C\u540D\u540C\u78BC\u4E14\u7121\u552F\u4E00 UID\uFF0C\u5DF2\u5217\u70BA\u5F85\u914D\u5C0D\uFF08\u4FDD\u8B77\u65E2\u6709\u5716\u9762\u8207\u898F\u683C\uFF09`);
    }
  }
  const exByCode = /* @__PURE__ */ new Map();
  const inByCode = /* @__PURE__ */ new Map();
  for (const s of existingSteps) {
    if (usedExisting.has(s.id) || ambiguousExistingIds.has(s.id)) continue;
    const arr = exByCode.get(s.stepCode) ?? [];
    arr.push(s);
    exByCode.set(s.stepCode, arr);
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx) || pendingIncomingSet.has(idx)) return;
    const arr = inByCode.get(row.stepCode) ?? [];
    arr.push(idx);
    inByCode.set(row.stepCode, arr);
  });
  for (const [code, inIdxs] of inByCode.entries()) {
    const exList = (exByCode.get(code) ?? []).filter((e) => !usedExisting.has(e.id));
    if (exList.length === 1 && inIdxs.length === 1) {
      const row = incomingRows[inIdxs[0]];
      assignedIncoming.set(inIdxs[0], exList[0]);
      usedExisting.add(exList[0].id);
      warnings.push(`\u7B2C ${row.sourceRow ?? inIdxs[0] + 1} \u5217\u7AD9\u865F\u300C${code}\u300D\u540D\u7A31\u7531\u300C${exList[0].name}\u300D\u8B8A\u66F4\u70BA\u300C${row.name}\u300D\uFF0C\u5DF2\u6309\u552F\u4E00\u7AD9\u865F\u5C0D\u61C9`);
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      const candidateIds = exList.map((e) => e.id);
      candidateIds.forEach((id) => ambiguousExistingIds.add(id));
      for (const idx of inIdxs) {
        const row = incomingRows[idx];
        pendingIncomingSet.add(idx);
        pendingPairing.push({
          incomingIndex: idx,
          incoming: row,
          newOrder: idx + 1,
          candidateExistingIds: candidateIds,
          reason: `\u7AD9\u865F\u300C${code}\u300D\uFF08${row.name}\uFF09\u5728\u539F\u6D41\u7A0B\u6709 ${exList.length} \u500B\u540C\u7AD9\u78BC\u5BE6\u4F8B\u4E14\u540D\u7A31\u4E0D\u7B26\uFF0C\u7121\u6CD5\u81EA\u52D5\u5B89\u5168\u5C0D\u61C9\uFF0C\u5DF2\u5217\u70BA\u5F85\u914D\u5C0D`
        });
      }
      warnings.push(`\u7AD9\u865F\u300C${code}\u300D\u5B58\u5728\u6B67\u7FA9\uFF08\u65E2\u6709 ${exList.length} \u7B46\u3001\u532F\u5165 ${inIdxs.length} \u7B46\uFF09\uFF0C\u5DF2\u5217\u70BA\u5F85\u914D\u5C0D\u4E26\u4FDD\u8B77\u65E2\u6709\u7AD9\u9EDE`);
    }
  }
  let modifiedCount = 0;
  let movedCount = 0;
  let unchangedCount = 0;
  incomingRows.forEach((row, idx) => {
    const newOrder = idx + 1;
    if (pendingIncomingSet.has(idx)) return;
    const found = assignedIncoming.get(idx);
    if (found) {
      const { nextPatch, changeDetails, hasEngineeringChange } = computeMatchedPatchAndChanges(found, row, newOrder);
      const changes = changeDetails.map((c) => c.label);
      const moved = found.order !== newOrder;
      const modified = changeDetails.length > 0;
      if (modified) modifiedCount++;
      if (moved) movedCount++;
      if (!modified && !moved) unchangedCount++;
      matched.push({
        existingId: found.id,
        incomingIndex: idx,
        incoming: row,
        moved,
        modified,
        hasEngineeringChange,
        changes,
        changeDetails,
        nextPatch,
        oldOrder: found.order,
        newOrder
      });
    } else {
      added.push({ incomingIndex: idx, incoming: row, newOrder });
    }
  });
  const removed = existingSteps.filter((s) => !usedExisting.has(s.id)).map((existing) => inspectRemovedStep(existing, doc, ambiguousExistingIds.has(existing.id)));
  const removedWithWorkCount = removed.filter(
    (r) => r.hasDrawingWork || r.hasDesignChecks || r.hasVariantOverrides || r.hasMeasurements
  ).length;
  if (removedWithWorkCount > 0) {
    warnings.push(`\u5075\u6E2C\u5230 ${removedWithWorkCount} \u500B\u672A\u5339\u914D\u7AD9\u9EDE\u542B\u6709\u65E2\u6709\u5716\u9762\u3001\u898F\u683C\u3001\u91CF\u6E2C\u6216\u5BE6\u9A57\u8B8A\u9AD4\u6210\u679C\uFF0C\u5957\u7528\u524D\u8ACB\u78BA\u8A8D\u4FDD\u7559\u6216\u79FB\u9664`);
  }
  return {
    matched,
    added,
    removed,
    pendingPairing,
    warnings,
    modifiedCount,
    movedCount,
    unchangedCount,
    removedWithWorkCount,
    pendingPairingCount: pendingPairing.length
  };
}

// src/features/profile/process/impact.ts
function getSortedSteps(flow) {
  return [...flow.steps].sort((a, b) => a.order - b.order);
}
function getActiveVariant(flow, variantId) {
  const id = variantId ?? flow.activeVariantId;
  return flow.variants.find((v) => v.id === id) ?? flow.variants[0];
}
function getEffectiveSectionState(step, sectionId, variant) {
  const base = step.sections[sectionId] ?? { sectionId, mode: "pending", syncState: "pending" };
  const ov = variant?.stepOverrides?.[step.id]?.[sectionId];
  if (!ov) return base;
  return { ...base, ...ov, sectionId };
}
function analyzeUpstreamImpact(doc, changedStepId, sectionId, variantId) {
  const flow = doc.processFlow;
  if (!flow) return null;
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id;
  const variant = getActiveVariant(flow, variantId);
  const sorted = getSortedSteps(flow);
  const startIdx = sorted.findIndex((s) => s.id === changedStepId);
  if (startIdx < 0) return null;
  const recomputeIds = [];
  const protectedManualIds = [];
  const protectedCheckpointIds = [];
  const skippedIndependentIds = [];
  const pendingIds = [];
  const downstreamOfManualIds = [];
  const affectedSet = /* @__PURE__ */ new Set([changedStepId]);
  const unverifiedAfterManual = /* @__PURE__ */ new Set();
  for (let i = startIdx + 1; i < sorted.length; i++) {
    const step = sorted[i];
    const st = getEffectiveSectionState(step, secId, variant);
    const prevStepId = sorted[i - 1].id;
    const deps = st.upstreamStepIds && st.upstreamStepIds.length > 0 ? st.upstreamStepIds : [prevStepId];
    const dependsOnAffected = deps.some((d) => affectedSet.has(d));
    const dependsOnUnverified = deps.some((d) => unverifiedAfterManual.has(d));
    if (st.independentBranch && !st.upstreamStepIds?.some((d) => affectedSet.has(d))) {
      skippedIndependentIds.push(step.id);
      continue;
    }
    if (!dependsOnAffected) continue;
    if (st.mode === "checkpoint") {
      protectedCheckpointIds.push(step.id);
      continue;
    }
    if (st.mode === "manual_override") {
      protectedManualIds.push(step.id);
      affectedSet.add(step.id);
      unverifiedAfterManual.add(step.id);
      continue;
    }
    if (st.mode === "pending") {
      pendingIds.push(step.id);
      affectedSet.add(step.id);
      unverifiedAfterManual.add(step.id);
      continue;
    }
    if (dependsOnUnverified) {
      downstreamOfManualIds.push(step.id);
      affectedSet.add(step.id);
      unverifiedAfterManual.add(step.id);
      continue;
    }
    recomputeIds.push(step.id);
    affectedSet.add(step.id);
  }
  const parts = [];
  if (recomputeIds.length) parts.push(`\u81EA\u52D5\u91CD\u7B97 ${recomputeIds.length} \u7AD9`);
  if (protectedManualIds.length) parts.push(`\u4FDD\u8B77\u4EBA\u5DE5\u7AD9 ${protectedManualIds.length} \u7AD9\uFF08\u6A19\u70BA\u5F85\u6838\u5C0D\uFF09`);
  if (downstreamOfManualIds.length) parts.push(`\u4EBA\u5DE5\u7AD9\u4E0B\u6E38\u5F85\u6838\u5C0D ${downstreamOfManualIds.length} \u7AD9`);
  if (protectedCheckpointIds.length) parts.push(`\u7368\u7ACB\u57FA\u6E96\u53D7\u4FDD\u8B77 ${protectedCheckpointIds.length} \u7AD9`);
  if (skippedIndependentIds.length) parts.push(`\u7368\u7ACB\u652F\u7DDA\u7565\u904E ${skippedIndependentIds.length} \u7AD9`);
  if (pendingIds.length) parts.push(`\u7DAD\u6301\u5F85\u88DC ${pendingIds.length} \u7AD9`);
  return {
    changedStepId,
    sectionId: secId,
    variantId: variant?.id ?? flow.activeVariantId,
    recomputeIds,
    protectedManualIds,
    protectedCheckpointIds,
    skippedIndependentIds,
    pendingIds,
    downstreamOfManualIds,
    summaryText: parts.length ? parts.join(" \xB7 ") : "\u7121\u4E0B\u6E38\u7AD9\u9EDE\u53D7\u5F71\u97FF"
  };
}

// src/features/profile/process/engine.ts
var EMPTY_SNAPSHOT = { nodeIds: [], nodes: {}, bindings: [] };
function cloneJson(v) {
  return JSON.parse(JSON.stringify(v));
}
function hasStepDependencyCycle(steps, sectionId, variant) {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const visiting = /* @__PURE__ */ new Set();
  const visited = /* @__PURE__ */ new Set();
  const path = [];
  const dfs = (id) => {
    if (visiting.has(id)) {
      const idx = path.indexOf(id);
      return idx >= 0 ? [...path.slice(idx), id] : [id];
    }
    if (visited.has(id)) return null;
    visiting.add(id);
    path.push(id);
    const step = byId.get(id);
    if (step) {
      const st = getEffectiveSectionState(step, sectionId, variant);
      for (const upId of st.upstreamStepIds ?? []) {
        if (byId.has(upId)) {
          const cyc = dfs(upId);
          if (cyc) return cyc;
        }
      }
    }
    path.pop();
    visiting.delete(id);
    visited.add(id);
    return null;
  };
  for (const s of steps) {
    const cyc = dfs(s.id);
    if (cyc) return cyc;
  }
  return null;
}
function diffSnapshots(before, after) {
  if (before === after) return { addedIds: [], removedIds: [], modifiedIds: [] };
  const beforeSet = new Set(before.nodeIds);
  const afterSet = new Set(after.nodeIds);
  const addedIds = [];
  const removedIds = [];
  const modifiedIds = [];
  for (const id of after.nodeIds) {
    if (!beforeSet.has(id)) {
      addedIds.push(id);
    } else if (JSON.stringify(before.nodes[id]) !== JSON.stringify(after.nodes[id])) {
      modifiedIds.push(id);
    }
  }
  for (const id of before.nodeIds) {
    if (!afterSet.has(id)) removedIds.push(id);
  }
  return { addedIds, removedIds, modifiedIds };
}
function buildMiniDocFromSnapshot(doc, artboardId, snap) {
  const refAb = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0];
  return {
    schemaVersion: doc.schemaVersion,
    id: doc.id,
    name: doc.name,
    updatedAt: doc.updatedAt,
    pubStyle: doc.pubStyle,
    activeArtboardId: refAb.id,
    artboards: [
      {
        id: refAb.id,
        name: refAb.name,
        width: refAb.width,
        height: refAb.height,
        scaleMode: refAb.scaleMode,
        calibration: refAb.calibration ? cloneJson(refAb.calibration) : void 0,
        styleOverrides: refAb.styleOverrides ? cloneJson(refAb.styleOverrides) : void 0,
        nodeIds: [...snap.nodeIds]
      }
    ],
    nodes: cloneJson(snap.nodes),
    bindings: cloneJson(snap.bindings),
    components: [],
    sharedSpecs: doc.sharedSpecs ? cloneJson(doc.sharedSpecs) : void 0,
    dimensionGroups: doc.dimensionGroups ? cloneJson(doc.dimensionGroups) : void 0,
    provenance: doc.provenance
  };
}
function extractSnapshotFromArtboard(doc, artboardId) {
  const ab = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0];
  if (!ab) return EMPTY_SNAPSHOT;
  const idSet = new Set(ab.nodeIds);
  const nodes = {};
  for (const nid of ab.nodeIds) {
    if (doc.nodes[nid]) nodes[nid] = cloneJson(doc.nodes[nid]);
  }
  const bindings = doc.bindings.filter((b) => idSet.has(b.sourceId) && idSet.has(b.targetId)).map((b) => cloneJson(b));
  return { nodeIds: [...ab.nodeIds], nodes, bindings };
}
function resolveProcessTimeline(doc, replayFn, sectionId, variantId) {
  const flow = doc.processFlow;
  if (!flow) return null;
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id;
  const variant = getActiveVariant(flow, variantId);
  const varId = variant?.id ?? flow.activeVariantId;
  const secDef = flow.sections.find((s) => s.id === secId);
  const baseAbId = secDef?.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id;
  const sorted = getSortedSteps(flow);
  const cycle = hasStepDependencyCycle(sorted, secId, variant);
  const byStepId = {};
  const resolvedList = [];
  let prevSnap = EMPTY_SNAPSHOT;
  let prevTrusted = true;
  let prevSourceStepId = null;
  let lastValidSnap = EMPTY_SNAPSHOT;
  let lastValidStep = null;
  let pendingCount = 0;
  let needsReviewCount = 0;
  let errorCount = 0;
  for (const step of sorted) {
    const st = getEffectiveSectionState(step, secId, variant);
    let inputSnap = prevSnap;
    let inputTrusted = prevTrusted;
    let inputSourceId = prevSourceStepId;
    if (st.upstreamStepIds && st.upstreamStepIds.length > 0) {
      const primaryUp = byStepId[st.upstreamStepIds[0]];
      if (primaryUp) {
        inputSnap = primaryUp.after;
        inputTrusted = st.upstreamStepIds.every((uid) => Boolean(byStepId[uid]?.trusted));
        inputSourceId = primaryUp.sourceStepId;
      } else {
        inputSnap = EMPTY_SNAPSHOT;
        inputTrusted = false;
        inputSourceId = null;
      }
    }
    if (cycle && cycle.includes(step.id)) {
      errorCount++;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: st.mode,
        syncState: "error",
        syncReason: `\u5075\u6E2C\u5230\u5FAA\u74B0\u4F9D\u8CF4\uFF1A${cycle.join(" \u2192 ")}`,
        beforeTrusted: false,
        trusted: false,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
        commandError: "CYCLE_DEPENDENCY"
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      continue;
    }
    if (st.mode === "pending") {
      pendingCount++;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: "pending",
        syncState: "pending",
        syncReason: st.syncReason ?? "\u5C1A\u7121\u7E6A\u5716\u8CC7\u6599\uFF08\u5F85\u88DC\uFF09",
        beforeTrusted: inputTrusted,
        trusted: false,
        isPending: true,
        before: inputSnap,
        after: inputSnap,
        // Shared reference, never copied; marked untrusted
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      prevSnap = inputSnap;
      prevTrusted = false;
      prevSourceStepId = inputSourceId;
      continue;
    }
    if (st.mode === "carry_forward") {
      const syncState2 = inputTrusted ? "synced" : "needs_review";
      if (!inputTrusted) needsReviewCount++;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: "carry_forward",
        syncState: syncState2,
        syncReason: inputTrusted ? "\u660E\u78BA\u6CBF\u7528\u524D\u7AD9\u7D50\u679C" : "\u4E0A\u6E38\u542B\u5F85\u88DC\u6216\u5F85\u6838\u5C0D\u7AD9\u9EDE\uFF0C\u6CBF\u7528\u7D50\u679C\u5F85\u6838\u5C0D",
        beforeTrusted: inputTrusted,
        trusted: inputTrusted,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        // O(1) shared reference!
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      if (inputTrusted) {
        lastValidSnap = inputSnap;
        lastValidStep = step;
      }
      prevSnap = inputSnap;
      prevTrusted = inputTrusted;
      prevSourceStepId = inputSourceId;
      continue;
    }
    if (st.mode === "checkpoint" || st.mode === "manual_override") {
      const snap = st.checkpoint ?? EMPTY_SNAPSHOT;
      const isReview = st.syncState === "needs_review" || st.mode === "manual_override" && !st.manualConfirmed && !inputTrusted;
      if (isReview) needsReviewCount++;
      const trusted = st.mode === "checkpoint" ? !isReview : !isReview;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: st.mode,
        syncState: isReview ? "needs_review" : "synced",
        syncReason: isReview ? st.syncReason ?? "\u4E0A\u6E38\u5DF2\u8B8A\u66F4\uFF0C\u4EBA\u5DE5\u7AD9\u4FDD\u7559\u65E2\u6709\u6210\u679C\u4E26\u6A19\u793A\u5F85\u6838\u5C0D" : st.mode === "checkpoint" ? "\u7368\u7ACB\u6AA2\u67E5\u9EDE\u57FA\u6E96" : "\u4EBA\u5DE5\u7AD9\u5DF2\u78BA\u8A8D",
        beforeTrusted: inputTrusted,
        trusted,
        isPending: false,
        before: inputSnap,
        after: snap,
        delta: diffSnapshots(inputSnap, snap),
        sourceStepId: step.id
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      lastValidSnap = snap;
      lastValidStep = step;
      prevSnap = snap;
      prevTrusted = trusted;
      prevSourceStepId = step.id;
      continue;
    }
    const cmds = st.commands ?? [];
    if (!cmds.length) {
      const syncState2 = inputTrusted ? "synced" : "needs_review";
      if (!inputTrusted) needsReviewCount++;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: "delta_commands",
        syncState: syncState2,
        syncReason: "\u7121\u8B8A\u66F4\u547D\u4EE4",
        beforeTrusted: inputTrusted,
        trusted: inputTrusted,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      prevSnap = inputSnap;
      prevTrusted = inputTrusted;
      prevSourceStepId = inputSourceId;
      continue;
    }
    const mini = buildMiniDocFromSnapshot(doc, baseAbId, inputSnap);
    const replayed = replayFn(mini, baseAbId, cmds);
    if (!replayed.ok) {
      errorCount++;
      const r2 = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: "delta_commands",
        syncState: "error",
        syncReason: replayed.reason,
        beforeTrusted: inputTrusted,
        trusted: false,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
        commandError: replayed.reason
      };
      byStepId[step.id] = r2;
      resolvedList.push(r2);
      prevSnap = inputSnap;
      prevTrusted = false;
      prevSourceStepId = inputSourceId;
      continue;
    }
    const afterSnap = extractSnapshotFromArtboard(replayed.doc, baseAbId);
    const syncState = inputTrusted ? "synced" : "needs_review";
    if (!inputTrusted) needsReviewCount++;
    const r = {
      stepId: step.id,
      stepCode: step.stepCode,
      stepName: step.name,
      order: step.order,
      mode: "delta_commands",
      syncState,
      syncReason: inputTrusted ? void 0 : "\u4E0A\u6E38\u5B58\u5728\u672A\u78BA\u8A8D\u7AD9\u9EDE\uFF0C\u6B64\u7AD9\u91CD\u7B97\u7D50\u679C\u5F85\u6838\u5C0D",
      beforeTrusted: inputTrusted,
      trusted: inputTrusted,
      isPending: false,
      before: inputSnap,
      after: afterSnap,
      delta: diffSnapshots(inputSnap, afterSnap),
      sourceStepId: step.id
    };
    byStepId[step.id] = r;
    resolvedList.push(r);
    lastValidSnap = afterSnap;
    lastValidStep = step;
    prevSnap = afterSnap;
    prevTrusted = inputTrusted;
    prevSourceStepId = step.id;
  }
  const isComplete = resolvedList.length > 0 && pendingCount === 0 && needsReviewCount === 0 && errorCount === 0 && !cycle;
  const gaps = [];
  if (pendingCount > 0) gaps.push(`${pendingCount} \u7AD9\u5F85\u88DC`);
  if (needsReviewCount > 0) gaps.push(`${needsReviewCount} \u7AD9\u5F85\u6838\u5C0D`);
  if (errorCount > 0) gaps.push(`${errorCount} \u7AD9\u7570\u5E38`);
  return {
    sectionId: secId,
    variantId: varId,
    steps: resolvedList,
    byStepId,
    finalView: {
      sectionId: secId,
      variantId: varId,
      snapshot: lastValidSnap,
      lastValidStepId: lastValidStep?.id ?? null,
      lastValidStepCode: lastValidStep?.stepCode,
      lastValidStepName: lastValidStep?.name,
      pendingCount,
      needsReviewCount,
      errorCount,
      isComplete,
      gapSummary: gaps.length ? `\u5C1A\u6709\u7F3A\u53E3\uFF08${gaps.join(" \xB7 ")}\uFF09\uFF0C\u76EE\u524D\u986F\u793A\u6700\u8FD1\u53EF\u4FE1\u7D50\u679C` : void 0
    },
    cycleStepIds: cycle
  };
}

// src/features/profile/process/specValidator.ts
var VALID_SPEC_UNITS = /* @__PURE__ */ new Set(["nm", "um", "A", "deg", "ratio"]);
function cleanFloat(n) {
  if (Math.abs(n) < 1e-12) return 0;
  return Number(n.toPrecision(12));
}
function unitGlyph(u) {
  return u === "um" ? "\u03BCm" : u === "A" ? "\xC5" : u === "deg" ? "\xB0" : u === "ratio" ? "" : u;
}
function validateDesignSpecRule(rule) {
  if (!rule || typeof rule !== "object") return "\u898F\u683C\u898F\u5247\u683C\u5F0F\u7121\u6548";
  if (!rule.name || !rule.name.trim()) return "\u898F\u683C\u6AA2\u67E5\u540D\u7A31\u4E0D\u53EF\u70BA\u7A7A\u767D";
  if (!VALID_SPEC_UNITS.has(rule.unit)) return `\u4E0D\u652F\u63F4\u7684\u898F\u683C\u55AE\u4F4D\uFF1A${String(rule.unit)}`;
  if (rule.min !== void 0 && !Number.isFinite(rule.min)) return "\u898F\u683C\u4E0B\u9650 (Min) \u5FC5\u9808\u70BA\u6709\u9650\u6578\u503C";
  if (rule.max !== void 0 && !Number.isFinite(rule.max)) return "\u898F\u683C\u4E0A\u9650 (Max) \u5FC5\u9808\u70BA\u6709\u9650\u6578\u503C";
  if (rule.nominal !== void 0 && !Number.isFinite(rule.nominal)) return "\u898F\u683C\u6A19\u7A31\u503C (Nominal) \u5FC5\u9808\u70BA\u6709\u9650\u6578\u503C";
  if (rule.min !== void 0 && rule.max !== void 0 && rule.min > rule.max) {
    return `\u4E0B\u9650 (${rule.min}) \u4E0D\u53EF\u5927\u65BC\u4E0A\u9650 (${rule.max})`;
  }
  if ((rule.scope === "step_before" || rule.scope === "step_after") && !rule.stepId?.trim()) {
    return "\u6307\u5B9A\u7AD9\u9EDE\u898F\u683C\u5FC5\u9808\u9078\u64C7\u76EE\u6A19\u7AD9\u9EDE (stepId)";
  }
  const terms = Array.isArray(rule.terms) ? rule.terms : [];
  if (rule.exprKind === "single_value") {
    if (terms.length !== 1) return `\u55AE\u4E00\u7279\u5FB5\u898F\u683C\u9700\u525B\u597D\u6307\u5B9A 1 \u500B\u904B\u7B97\u9805\uFF08\u76EE\u524D ${terms.length} \u9805\uFF09`;
  } else if (rule.exprKind === "sum") {
    if (terms.length < 2) return `\u8DE8\u5C64\u52A0\u7E3D\u898F\u683C\u81F3\u5C11\u9700 2 \u500B\u904B\u7B97\u9805\uFF08\u76EE\u524D ${terms.length} \u9805\uFF09`;
  } else if (rule.exprKind === "difference") {
    if (terms.length < 2) return `\u5DEE\u503C\uFF0F\u5269\u9918\u539A\u5EA6\u898F\u683C\u81F3\u5C11\u9700 2 \u500B\u904B\u7B97\u9805\uFF08\u76EE\u524D ${terms.length} \u9805\uFF09`;
    const hasPos = terms.some((t) => t.sign === 1);
    const hasNeg = terms.some((t) => t.sign === -1);
    if (!hasPos || !hasNeg) return "\u5DEE\u503C\uFF0F\u5269\u9918\u539A\u5EA6\u898F\u683C\u5FC5\u9808\u540C\u6642\u5305\u542B\u6B63\u9805 (+) \u8207\u6263\u6E1B\u9805 (\u2212)";
  } else if (rule.exprKind === "distance") {
    if (terms.length !== 2) return `\u9593\u8DDD\u898F\u683C\u9700\u660E\u78BA\u6307\u5B9A 2 \u500B\u7269\u4EF6\u7279\u5FB5\uFF08\u76EE\u524D ${terms.length} \u9805\uFF09`;
    if (!terms[0]?.ref?.nodeId || !terms[1]?.ref?.nodeId) {
      return "\u9593\u8DDD\u898F\u683C\u7684\u5169\u9805\u7686\u5FC5\u9808\u6307\u5B9A\u5BE6\u969B\u7D50\u69CB\u7269\u4EF6\uFF08\u4E0D\u53EF\u70BA\u5E38\u6578\uFF09";
    }
    if (terms[0].ref.nodeId === terms[1].ref.nodeId) {
      return "\u9593\u8DDD\u898F\u683C\u4E0D\u53EF\u6307\u5B9A\u540C\u4E00\u7269\u4EF6\u8207\u81EA\u8EAB\u8A08\u7B97\u9593\u8DDD";
    }
  } else {
    return `\u4E0D\u652F\u63F4\u7684\u904B\u7B97\u6A21\u5F0F\uFF1A${String(rule.exprKind)}`;
  }
  for (let i = 0; i < terms.length; i++) {
    const t = terms[i];
    if (!t || !t.ref || t.sign !== 1 && t.sign !== -1) {
      return `\u7B2C ${i + 1} \u500B\u904B\u7B97\u9805\u7F3A\u5C11\u6709\u6548\u6B63\u8CA0\u865F\u6216\u53C3\u8003\u5B9A\u7FA9`;
    }
    if (t.ref.constantOffset) {
      if (!Number.isFinite(t.ref.constantOffset.value)) {
        return `\u7B2C ${i + 1} \u500B\u904B\u7B97\u9805\u7684\u5E38\u6578\u503C\u7121\u6548\uFF08\u975E\u6709\u9650\u6578\u503C\uFF09`;
      }
      if (!VALID_SPEC_UNITS.has(t.ref.constantOffset.unit)) {
        return `\u7B2C ${i + 1} \u500B\u904B\u7B97\u9805\u7684\u5E38\u6578\u55AE\u4F4D\u7121\u6548`;
      }
      if (!areUnitsCompatible(t.ref.constantOffset.unit, rule.unit)) {
        return `\u7B2C ${i + 1} \u500B\u904B\u7B97\u9805\u5E38\u6578\u55AE\u4F4D ${t.ref.constantOffset.unit} \u8207\u898F\u683C\u55AE\u4F4D ${rule.unit} \u91CF\u7DB1\u4E0D\u7B26`;
      }
    } else if (!t.ref.nodeId?.trim()) {
      return `\u7B2C ${i + 1} \u500B\u904B\u7B97\u9805\u7F3A\u5C11\u76EE\u6A19\u7269\u4EF6\u6216\u5E38\u6578\u8A2D\u5B9A`;
    }
  }
  return null;
}
function validateCrossLayerConsistency(rule) {
  if (rule.terms.length <= 1) return null;
  const seenKeys = /* @__PURE__ */ new Set();
  const sections = /* @__PURE__ */ new Set();
  const locations = /* @__PURE__ */ new Set();
  const directions = /* @__PURE__ */ new Set();
  const datums = /* @__PURE__ */ new Set();
  for (const t of rule.terms) {
    if (t.ref.constantOffset) continue;
    const termPhase = t.ref.phase ?? (rule.scope === "step_before" && (!t.ref.stepId || t.ref.stepId === rule.stepId) ? "before" : "after");
    const dedupeKey = `${t.ref.stepId ?? rule.stepId ?? "cur"}::${termPhase}::${t.ref.sectionId ?? rule.sectionId ?? ""}::${t.ref.nodeId ?? ""}::${t.ref.paramKey ?? ""}`;
    if (seenKeys.has(dedupeKey)) {
      return "\u5075\u6E2C\u5230\u91CD\u8907\u5F15\u7528\u540C\u4E00\u7279\u5FB5\uFF0C\u7981\u6B62\u91CD\u8907\u52A0\u7E3D";
    }
    seenKeys.add(dedupeKey);
    if (t.ref.sectionId) sections.add(t.ref.sectionId);
    if (t.ref.location) locations.add(t.ref.location);
    if (t.ref.direction) directions.add(t.ref.direction);
    if (t.ref.datum) datums.add(t.ref.datum);
  }
  if (sections.size > 1) return "\u8DE8\u4E0D\u540C\u5256\u9762\u5207\u9762\uFF0C\u4E0D\u53EF\u76F4\u63A5\u9032\u884C\u8DE8\u5C64\u904B\u7B97";
  if (locations.size > 1) return "\u5F15\u7528\u7279\u5FB5\u4F4D\u65BC\u4E0D\u540C\u4F4D\u7F6E\uFF0C\u7121\u6CD5\u76F4\u63A5\u52A0\u6E1B";
  if (directions.size > 1) return "\u5F15\u7528\u7279\u5FB5\u91CF\u6E2C\u65B9\u5411\u4E0D\u4E00\u81F4\uFF0C\u7121\u6CD5\u76F4\u63A5\u52A0\u6E1B";
  if (datums.size > 1) return "\u5F15\u7528\u7279\u5FB5\u57FA\u6E96\u9762\u4E0D\u4E00\u81F4\uFF0C\u7121\u6CD5\u76F4\u63A5\u52A0\u6E1B";
  return null;
}
function evaluateDistanceOnSnapshot(ctx, rule) {
  if (rule.terms.length !== 2) {
    return { ok: false, status: "needs_review", reason: "\u9593\u8DDD\u6AA2\u67E5\u9700\u660E\u78BA\u6307\u5B9A\u5169\u500B\u7279\u5FB5" };
  }
  if (!ctx.trusted) return { ok: false, status: "needs_review", reason: ctx.untrustedReason || "\u4F86\u6E90\u7AD9\u9EDE\u5C1A\u672A\u78BA\u8A8D" };
  const ab = ctx.artboard;
  if (!ab || ab.scaleMode !== "calibrated" || !ab.calibration || !(ab.calibration.pxPerUm > 0) || ab.styleOverrides?.nonUniformHint) {
    return { ok: false, status: "insufficient_data", reason: "\u756B\u677F\u672A\u5B8C\u6210\u7B49\u6BD4\u4F8B\u6821\u6B63\uFF0C\u7121\u6CD5\u8A08\u7B97\u7269\u7406\u9593\u8DDD" };
  }
  if (!areUnitsCompatible("um", rule.unit)) {
    return { ok: false, status: "needs_review", reason: `\u9593\u8DDD\u6AA2\u67E5\u50C5\u652F\u63F4\u9577\u5EA6\u55AE\u4F4D\uFF08\u76EE\u524D\u70BA ${rule.unit}\uFF09` };
  }
  const a = rule.terms[0].ref.nodeId ? ctx.nodes[rule.terms[0].ref.nodeId] : void 0;
  const b = rule.terms[1].ref.nodeId ? ctx.nodes[rule.terms[1].ref.nodeId] : void 0;
  if (!a || !b) return { ok: false, status: "insufficient_data", reason: "\u627E\u4E0D\u5230\u9593\u8DDD\u6AA2\u67E5\u6240\u9700\u7684\u5169\u500B\u76EE\u6A19\u7269\u4EF6" };
  const unsupportedNode = (n) => {
    if (n.type === "group") return `\u7FA4\u7D44\u300C${n.name}\u300D\u7121\u6CD5\u76F4\u63A5\u4EE5\u5916\u63A5\u77E9\u5F62\u8A08\u7B97\u7CBE\u78BA\u5DE5\u7A0B\u9593\u8DDD`;
    if (n.type === "branch") return `\u659C\u5411\u5206\u652F\u300C${n.name}\u300D\u975E\u8EF8\u5C0D\u9F4A\u77E9\u5F62\uFF0C\u7121\u6CD5\u4EE5\u5916\u63A5\u77E9\u5F62\u63A8\u7B97\u7CBE\u78BA\u5DE5\u7A0B\u9593\u8DDD`;
    if (n.type === "path") return `\u81EA\u7531\u8DEF\u5F91\u300C${n.name}\u300D\u53EF\u80FD\u70BA\u975E\u77E9\u5F62\u6216\u659C\u908A\uFF0C\u7121\u6CD5\u4EE5\u5916\u63A5\u77E9\u5F62\u63A8\u7B97\u7CBE\u78BA\u5DE5\u7A0B\u9593\u8DDD`;
    if (n.type === "trench" && n.taper > 0) {
      return `\u659C\u58C1\u6E9D\u69FD\u300C${n.name}\u300D(taper=${n.taper}) \u5074\u58C1\u50BE\u659C\uFF0C\u7121\u6CD5\u76F4\u63A5\u4EE5\u5916\u63A5\u77E9\u5F62\u8DDD\u96E2\u7576\u6210\u7CBE\u78BA\u5DE5\u7A0B\u9593\u8DDD`;
    }
    return null;
  };
  const errA = unsupportedNode(a);
  if (errA) return { ok: false, status: "needs_review", reason: errA };
  const errB = unsupportedNode(b);
  if (errB) return { ok: false, status: "needs_review", reason: errB };
  const ba = getNodeBounds(a);
  const bb = getNodeBounds(b);
  const dir = rule.terms[0].ref.direction ?? "horizontal";
  let gapPx = 0;
  if (dir === "vertical") {
    const horizOverlap = Math.min(ba.x + ba.w, bb.x + bb.w) - Math.max(ba.x, bb.x);
    if (horizOverlap <= 0) {
      return { ok: false, status: "needs_review", reason: `\u300C${a.name}\u300D\u8207\u300C${b.name}\u300D\u5728\u6C34\u5E73\u6295\u5F71\u4E0A\u7121\u91CD\u758A\uFF0C\u7121\u6CD5\u5B9A\u7FA9\u5782\u76F4\u9593\u8DDD` };
    }
    const [top, bot] = ba.y <= bb.y ? [ba, bb] : [bb, ba];
    gapPx = bot.y - (top.y + top.h);
  } else {
    const vertOverlap = Math.min(ba.y + ba.h, bb.y + bb.h) - Math.max(ba.y, bb.y);
    if (vertOverlap <= 0) {
      return { ok: false, status: "needs_review", reason: `\u300C${a.name}\u300D\u8207\u300C${b.name}\u300D\u5728\u5782\u76F4\u6295\u5F71\u4E0A\u7121\u91CD\u758A\uFF0C\u7121\u6CD5\u5B9A\u7FA9\u6C34\u5E73\u9593\u8DDD` };
    }
    const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba];
    gapPx = right.x - (left.x + left.w);
  }
  if (!Number.isFinite(gapPx)) return { ok: false, status: "insufficient_data", reason: "\u7121\u6CD5\u8A08\u7B97\u5E7E\u4F55\u9593\u8DDD" };
  if (gapPx < 0) {
    return { ok: false, status: "needs_review", reason: `\u300C${a.name}\u300D\u8207\u300C${b.name}\u300D\u5E7E\u4F55\u91CD\u758A\uFF0C\u7121\u6CD5\u4EE5\u6B63\u9593\u8DDD\u5224\u5B9A` };
  }
  const um = gapPx / ab.calibration.pxPerUm;
  const val = cleanFloat(convertUnitValue(um, "um", rule.unit));
  return {
    ok: true,
    value: val,
    expr: `\u9593\u8DDD(${a.name}, ${b.name}) = ${formatPreciseNumber(val)} ${unitGlyph(rule.unit)}`,
    sources: [
      { stepId: rule.stepId, stepCode: ctx.stepCode, nodeId: a.id, label: a.name },
      { stepId: rule.stepId, stepCode: ctx.stepCode, nodeId: b.id, label: b.name }
    ]
  };
}

// src/features/profile/process/specChecker.ts
function cleanFloat2(n) {
  if (Math.abs(n) < 1e-12) return 0;
  return Number(n.toPrecision(12));
}
function unitGlyph2(u) {
  return u === "um" ? "\u03BCm" : u === "A" ? "\xC5" : u === "deg" ? "\xB0" : u === "ratio" ? "" : u;
}
function resolveSnapshotForRule(doc, timeline, scope, stepId) {
  if (scope === "single_doc") {
    const ab2 = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
    return { nodes: doc.nodes, trusted: true, artboard: ab2 };
  }
  if (!timeline) {
    const ab2 = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
    return {
      nodes: {},
      trusted: false,
      untrustedReason: "\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow\uFF0C\u7121\u6CD5\u53D6\u5F97\u6307\u5B9A\u7AD9\u9EDE\u6216 Final \u5DE5\u7A0B\u8CC7\u6599",
      artboard: ab2
    };
  }
  const secDef = doc.processFlow?.sections.find((s) => s.id === timeline.sectionId);
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0];
  if (scope === "final") {
    const fv = timeline.finalView;
    return {
      nodes: fv.snapshot.nodes,
      trusted: fv.isComplete,
      untrustedReason: fv.gapSummary || (fv.isComplete ? void 0 : "Final \u6D41\u7A0B\u5C1A\u672A\u5B8C\u6574\u78BA\u8A8D\uFF0C\u4E0D\u53EF\u5BA3\u544A\u5408\u683C"),
      stepCode: "Final",
      stepName: "Final Profile",
      artboard: ab
    };
  }
  if (!stepId) {
    return { nodes: {}, trusted: false, untrustedReason: "\u898F\u5247\u672A\u6307\u5B9A\u76EE\u6A19\u7AD9\u9EDE", artboard: ab };
  }
  const st = timeline.byStepId[stepId];
  if (!st) {
    return { nodes: {}, trusted: false, untrustedReason: `\u627E\u4E0D\u5230\u6307\u5B9A\u7AD9\u9EDE ${stepId}`, artboard: ab };
  }
  const snap = scope === "step_before" ? st.before : st.after;
  const trusted = scope === "step_before" ? st.beforeTrusted : st.trusted && !st.isPending && !st.commandError;
  return {
    nodes: snap.nodes,
    trusted,
    untrustedReason: scope === "step_before" ? st.beforeTrusted ? void 0 : "\u4E0A\u6E38\u7AD9\u9EDE\u5C1A\u6709\u7F3A\u53E3\u6216\u672A\u78BA\u8A8D\uFF0C\u9032\u7AD9\u72C0\u614B\u5F85\u6838\u5C0D" : st.commandError ?? st.syncReason,
    stepCode: st.stepCode,
    stepName: st.stepName,
    artboard: ab
  };
}
function resolveSingleTerm(doc, timeline, rule, ref, allowUntrustedReference = false) {
  if (ref.constantOffset) {
    const c = ref.constantOffset;
    if (!Number.isFinite(c.value)) {
      return { ok: false, status: "insufficient_data", reason: "\u5E38\u6578\u8F38\u5165\u503C\u7121\u6548" };
    }
    if (!areUnitsCompatible(c.unit, rule.unit)) {
      return { ok: false, status: "needs_review", reason: `\u5E38\u6578\u55AE\u4F4D ${c.unit} \u8207\u898F\u683C\u55AE\u4F4D ${rule.unit} \u91CF\u7DB1\u4E0D\u7B26` };
    }
    const val = cleanFloat2(convertUnitValue(c.value, c.unit, rule.unit));
    const label2 = c.label || c.source || "\u88FD\u7A0B\u8B8A\u66F4\u91CF";
    return {
      ok: true,
      valueInTargetUnit: val,
      sourceRef: {
        stepId: ref.stepId,
        label: label2,
        valueText: `${formatPreciseNumber(c.value)} ${unitGlyph2(c.unit)}`.trim()
      },
      exprPiece: `${label2} (${formatPreciseNumber(c.value)} ${unitGlyph2(c.unit)})`
    };
  }
  const termStepId = ref.stepId ?? rule.stepId;
  let termScope;
  if (ref.phase === "before") {
    termScope = "step_before";
  } else if (ref.phase === "after") {
    termScope = "step_after";
  } else if (ref.stepId) {
    termScope = rule.scope === "step_before" && ref.stepId === rule.stepId ? "step_before" : "step_after";
  } else {
    termScope = rule.scope;
  }
  if (!timeline && (termScope !== "single_doc" || ref.stepId || ref.phase)) {
    return {
      ok: false,
      status: "insufficient_data",
      reason: "\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow\uFF0C\u7121\u6CD5\u8B80\u53D6\u6307\u5B9A\u7AD9\u9EDE\u6216 Final \u5DE5\u7A0B\u4F86\u6E90",
      sourceRef: { stepId: termStepId, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || "\u7F3A\u5C11\u88FD\u7A0B Flow" }
    };
  }
  const ctx = resolveSnapshotForRule(doc, timeline, termScope, termStepId);
  const stepResolved = termStepId ? timeline?.byStepId[termStepId] : void 0;
  const nodeCreatedAtThisStep = Boolean(
    termScope === "step_after" && ref.nodeId && stepResolved && !stepResolved.commandError && !stepResolved.isPending && stepResolved.delta.addedIds.includes(ref.nodeId)
  );
  if (!ctx.trusted && !nodeCreatedAtThisStep && !allowUntrustedReference) {
    return {
      ok: false,
      status: "needs_review",
      reason: ctx.untrustedReason || "\u4F86\u6E90\u7AD9\u9EDE\u5C1A\u672A\u78BA\u8A8D\u6216\u5B58\u5728\u7570\u5E38\uFF0C\u4E0D\u53EF\u5BA3\u7A31\u5408\u683C",
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || "\u672A\u77E5\u4F86\u6E90" }
    };
  }
  const node = ref.nodeId ? ctx.nodes[ref.nodeId] : void 0;
  if (!node) {
    return {
      ok: false,
      status: "insufficient_data",
      reason: `\u627E\u4E0D\u5230\u76EE\u6A19\u7269\u4EF6\u300C${ref.label || ref.nodeId || "\u672A\u6307\u5B9A"}\u300D`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || "\u7F3A\u6F0F\u7269\u4EF6" }
    };
  }
  const paramKey = ref.paramKey || "thickness";
  const spec = node.specs?.[paramKey];
  if (!spec) {
    return {
      ok: false,
      status: "insufficient_data",
      reason: `\u7269\u4EF6\u300C${node.name}\u300D\u7F3A\u5C11 ${paramKey} \u5DE5\u7A0B\u8CC7\u6599`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` }
    };
  }
  if (spec.designValue === void 0 || !Number.isFinite(spec.designValue)) {
    return {
      ok: false,
      status: "insufficient_data",
      reason: `\u7269\u4EF6\u300C${node.name}\u300D\u50C5\u6709\u898F\u683C\u6A19\u7A31\u6216\u672A\u586B\u5BE6\u969B\u8A2D\u8A08\u503C\uFF08\u4E0D\u53EF\u62FF\u898F\u683C\u6A19\u7A31\u81EA\u8B49\u5408\u683C\uFF09`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` }
    };
  }
  if (!areUnitsCompatible(spec.unit, rule.unit)) {
    return {
      ok: false,
      status: "needs_review",
      reason: `\u7269\u4EF6\u300C${node.name}\u300D\u55AE\u4F4D ${spec.unit} \u8207\u898F\u683C\u55AE\u4F4D ${rule.unit} \u91CF\u7DB1\u4E0D\u7B26`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` }
    };
  }
  const converted = cleanFloat2(convertUnitValue(spec.designValue, spec.unit, rule.unit));
  const label = ref.label || `${ctx.stepCode ? `${ctx.stepCode} ` : ""}${node.name}`;
  return {
    ok: true,
    valueInTargetUnit: converted,
    sourceRef: {
      stepId: termStepId,
      stepCode: ctx.stepCode,
      nodeId: node.id,
      paramKey,
      label,
      valueText: `${formatPreciseNumber(spec.designValue)} ${unitGlyph2(spec.unit)}`.trim()
    },
    exprPiece: `${label} (${formatPreciseNumber(spec.designValue)} ${unitGlyph2(spec.unit)})`
  };
}
function evaluateDesignRule(doc, rule, timeline) {
  const stepMeta = rule.stepId && timeline?.byStepId[rule.stepId] ? { stepCode: timeline.byStepId[rule.stepId].stepCode, stepName: timeline.byStepId[rule.stepId].stepName } : rule.scope === "final" ? { stepCode: "Final", stepName: "Final Profile" } : { stepCode: void 0, stepName: void 0 };
  const makeEarly = (status2, reason2, expr = rule.name || "", refs = []) => ({
    ruleId: rule.id,
    ruleName: rule.name || "\u672A\u547D\u540D\u898F\u5247",
    scope: rule.scope,
    stepId: rule.stepId,
    stepCode: stepMeta.stepCode,
    stepName: stepMeta.stepName,
    sectionId: rule.sectionId,
    status: status2,
    unit: rule.unit,
    min: rule.min,
    max: rule.max,
    nominal: rule.nominal,
    reason: reason2,
    expressionText: expr,
    sourceRefs: refs
  });
  if (rule.enabled === false) return makeEarly("not_applicable", "\u6B64\u898F\u5247\u5DF2\u505C\u7528");
  if (!timeline && rule.scope !== "single_doc") {
    return makeEarly("insufficient_data", "\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow\uFF0C\u7121\u6CD5\u8A55\u4F30\u6307\u5B9A\u7AD9\u9EDE\u6216 Final \u8A2D\u8A08\u898F\u683C\uFF08\u55AE\u5716\u898F\u5247\u4E0D\u53D7\u5F71\u97FF\uFF09");
  }
  if (rule.sectionId && timeline && rule.sectionId !== timeline.sectionId) {
    return makeEarly("not_applicable", `\u898F\u5247\u5C6C\u65BC\u5176\u4ED6\u5207\u9762 (${rule.sectionId})`);
  }
  if (timeline?.cycleStepIds && timeline.cycleStepIds.length > 0 && rule.scope !== "single_doc") {
    return makeEarly("needs_review", `\u88FD\u7A0B\u6D41\u7A0B\u5B58\u5728\u5FAA\u74B0\u4F9D\u8CF4\uFF08${timeline.cycleStepIds.join(" \u2192 ")}\uFF09\uFF0C\u7121\u6CD5\u5224\u5B9A\u5408\u683C`);
  }
  const structuralErr = validateDesignSpecRule(rule);
  if (structuralErr) return makeEarly("insufficient_data", structuralErr);
  const consistencyErr = validateCrossLayerConsistency(rule);
  if (consistencyErr) return makeEarly("needs_review", consistencyErr);
  const finalIncomplete = Boolean(rule.scope === "final" && timeline && !timeline.finalView.isComplete);
  let actualValue;
  let exprText;
  let sourceRefs;
  if (rule.exprKind === "distance") {
    const ctx = resolveSnapshotForRule(doc, timeline, rule.scope, rule.stepId);
    const dist = evaluateDistanceOnSnapshot(ctx, rule);
    if (!dist.ok) return makeEarly(dist.status, dist.reason);
    actualValue = dist.value;
    exprText = dist.expr;
    sourceRefs = dist.sources;
  } else {
    let acc = 0;
    const pieces = [];
    sourceRefs = [];
    for (let i = 0; i < rule.terms.length; i++) {
      const term = rule.terms[i];
      const res = resolveSingleTerm(doc, timeline, rule, term.ref);
      if (!res.ok) {
        if (res.sourceRef) sourceRefs.push(res.sourceRef);
        let refValText = "";
        if (finalIncomplete && timeline?.finalView.lastValidStepId) {
          const refTry = resolveSingleTerm(doc, timeline, rule, term.ref, true);
          if (refTry.ok) {
            refValText = `\uFF08\u6700\u8FD1\u6709\u6548\u7AD9 ${timeline.finalView.lastValidStepCode ?? ""} \u53C3\u8003\u503C\uFF1A${formatPreciseNumber(refTry.valueInTargetUnit)} ${unitGlyph2(rule.unit)}\uFF09`;
          }
        }
        return makeEarly(res.status, `${res.reason}${refValText}`, pieces.join(" "), sourceRefs);
      }
      acc = cleanFloat2(acc + term.sign * res.valueInTargetUnit);
      sourceRefs.push(res.sourceRef);
      if (i === 0) pieces.push(term.sign < 0 ? `\u2212 ${res.exprPiece}` : res.exprPiece);
      else pieces.push(term.sign < 0 ? `\u2212 ${res.exprPiece}` : `+ ${res.exprPiece}`);
    }
    actualValue = acc;
    exprText = `${pieces.join(" ")} = ${formatPreciseNumber(actualValue)} ${unitGlyph2(rule.unit)}`.trim();
  }
  const hasLimits = rule.min !== void 0 || rule.max !== void 0;
  const scale = Math.max(1, Math.abs(actualValue), Math.abs(rule.min ?? 0), Math.abs(rule.max ?? 0));
  const eps = 1e-12 * scale;
  const deltaToNominal = rule.nominal !== void 0 ? cleanFloat2(actualValue - rule.nominal) : void 0;
  let status;
  let violationAmount;
  let violationSide;
  let reason;
  if (!hasLimits) {
    status = "reference_only";
    reason = deltaToNominal !== void 0 ? `\u50C5\u4F9B\u5C0D\u7167\uFF08\u7121\u5141\u6536\u4E0A\u4E0B\u9650\uFF0C\u8207\u6A19\u7A31\u5DEE ${deltaToNominal > 0 ? "+" : ""}${formatPreciseNumber(deltaToNominal)} ${unitGlyph2(rule.unit)}\uFF09` : "\u50C5\u4F9B\u5C0D\u7167\uFF08\u672A\u8A2D\u5B9A\u5141\u6536\u4E0A\u4E0B\u9650\uFF09";
  } else if (rule.max !== void 0 && actualValue - rule.max > eps) {
    status = "ng";
    violationAmount = cleanFloat2(actualValue - rule.max);
    violationSide = "above";
    reason = `\u8D85\u51FA\u4E0A\u9650 ${formatPreciseNumber(violationAmount)} ${unitGlyph2(rule.unit)}\uFF08\u5BE6\u969B ${formatPreciseNumber(actualValue)} > \u4E0A\u9650 ${formatPreciseNumber(rule.max)} ${unitGlyph2(rule.unit)}\uFF09`;
  } else if (rule.min !== void 0 && rule.min - actualValue > eps) {
    status = "ng";
    violationAmount = cleanFloat2(rule.min - actualValue);
    violationSide = "below";
    reason = `\u4F4E\u65BC\u4E0B\u9650 ${formatPreciseNumber(violationAmount)} ${unitGlyph2(rule.unit)}\uFF08\u5BE6\u969B ${formatPreciseNumber(actualValue)} < \u4E0B\u9650 ${formatPreciseNumber(rule.min)} ${unitGlyph2(rule.unit)}\uFF09`;
  } else if (finalIncomplete) {
    status = "needs_review";
    reason = `${timeline?.finalView.gapSummary || "\u6D41\u7A0B\u5C1A\u6709\u672A\u78BA\u8A8D\u7AD9\u9EDE"}\uFF0C\u4E0D\u53EF\u5BA3\u544A Final \u5408\u683C\uFF08\u76EE\u524D\u5DF2\u77E5\u53C3\u8003\u503C\uFF1A${formatPreciseNumber(actualValue)} ${unitGlyph2(rule.unit)}\uFF09`;
  } else {
    status = "pass";
    reason = "\u7B26\u5408\u8A2D\u8A08\u898F\u683C\u754C\u9650";
  }
  return {
    ruleId: rule.id,
    ruleName: rule.name,
    scope: rule.scope,
    stepId: rule.stepId,
    stepCode: stepMeta.stepCode,
    stepName: stepMeta.stepName,
    sectionId: rule.sectionId,
    status,
    actualValue,
    unit: rule.unit,
    min: rule.min,
    max: rule.max,
    nominal: rule.nominal,
    deltaToNominal,
    violationAmount,
    violationSide,
    reason,
    expressionText: exprText,
    sourceRefs
  };
}
function evaluateAllDesignChecks(doc, timeline) {
  const rules = doc.designChecks ?? [];
  const results = rules.map((r) => evaluateDesignRule(doc, r, timeline));
  const ngCount = results.filter((r) => r.status === "ng").length;
  const needsReviewCount = results.filter((r) => r.status === "needs_review").length;
  const insufficientCount = results.filter((r) => r.status === "insufficient_data").length;
  const referenceOnlyCount = results.filter((r) => r.status === "reference_only").length;
  const passCount = results.filter((r) => r.status === "pass").length;
  const applicableCheckedCount = results.filter((r) => r.status !== "not_applicable").length;
  const finalNgCount = results.filter((r) => r.status === "ng" && r.scope === "final").length;
  const intermediateNgCount = results.filter((r) => r.status === "ng" && r.scope !== "final").length;
  const allCheckedPassed = applicableCheckedCount > 0 && ngCount === 0 && needsReviewCount === 0 && insufficientCount === 0 && passCount > 0;
  let statusBanner = "\u5C1A\u672A\u8A2D\u5B9A\u8A2D\u8A08\u898F\u683C\u6AA2\u67E5";
  if (ngCount > 0) {
    const parts = [`NG ${ngCount}`];
    if (intermediateNgCount > 0) parts.push(`\u4E2D\u9593\u7AD9 ${intermediateNgCount}`);
    if (finalNgCount > 0) parts.push(`Final ${finalNgCount}`);
    if (needsReviewCount > 0) parts.push(`\u5F85\u6838\u5C0D ${needsReviewCount}`);
    statusBanner = parts.join(" \xB7 ");
  } else if (needsReviewCount > 0 || insufficientCount > 0) {
    statusBanner = `\u5F85\u6838\u5C0D ${needsReviewCount + insufficientCount} \xB7 \u5DF2\u901A\u904E ${passCount}`;
  } else if (allCheckedPassed) {
    statusBanner = `\u5DF2\u6AA2\u9805\u76EE\u7B26\u5408 (${passCount}/${applicableCheckedCount})`;
  } else if (referenceOnlyCount > 0) {
    statusBanner = `\u50C5\u4F9B\u5C0D\u7167 ${referenceOnlyCount} \u9805\uFF08\u7121\u5141\u6536\u754C\u9650\uFF09`;
  }
  return {
    results,
    ngCount,
    needsReviewCount,
    insufficientCount,
    referenceOnlyCount,
    passCount,
    applicableCheckedCount,
    finalNgCount,
    intermediateNgCount,
    allCheckedPassed,
    statusBanner
  };
}
function diffDesignChecks(before, after) {
  const prevMap = new Map(before.results.map((r) => [r.ruleId, r]));
  const newNg = [];
  const persistentNg = [];
  const resolvedNg = [];
  const needsReview = [];
  for (const cur of after.results) {
    const prev = prevMap.get(cur.ruleId);
    if (cur.status === "ng") {
      if (prev?.status === "ng") persistentNg.push(cur);
      else newNg.push(cur);
    } else if (cur.status === "needs_review" || cur.status === "insufficient_data") {
      needsReview.push(cur);
    }
    if (prev?.status === "ng" && cur.status !== "ng") resolvedNg.push(cur);
  }
  const parts = [];
  if (newNg.length) parts.push(`\u65B0\u589E NG ${newNg.length}`);
  if (persistentNg.length) parts.push(`\u6301\u7E8C NG ${persistentNg.length}`);
  if (resolvedNg.length) parts.push(`\u5DF2\u89E3\u9664 ${resolvedNg.length}`);
  if (needsReview.length) parts.push(`\u5F85\u6838\u5C0D ${needsReview.length}`);
  return {
    newNg,
    persistentNg,
    resolvedNg,
    needsReview,
    summaryText: parts.length ? parts.join(" \xB7 ") : "\u8A2D\u8A08\u898F\u683C\u6AA2\u67E5\u72C0\u614B\u7121\u8B8A\u5316"
  };
}

// src/features/profile/process/flowHandlers.ts
function ensureFlow(doc) {
  return doc.processFlow ?? null;
}
function writeSectionState(flow, step, sectionId, patch, variantId) {
  const activeVar = getActiveVariant(flow, variantId);
  const isBaseline = !activeVar || activeVar.id === flow.variants[0]?.id;
  if (isBaseline) {
    const cur = step.sections[sectionId] ?? { sectionId, mode: "pending" };
    step.sections[sectionId] = { ...cur, ...patch, sectionId };
  } else {
    if (!activeVar.stepOverrides[step.id]) activeVar.stepOverrides[step.id] = {};
    const cur = activeVar.stepOverrides[step.id][sectionId] ?? {};
    activeVar.stepOverrides[step.id][sectionId] = { ...cur, ...patch, sectionId };
  }
}
function markDownstreamNeedsReview(doc, changedStepId, sectionId, variantId) {
  const flow = doc.processFlow;
  if (!flow) return;
  const impact = analyzeUpstreamImpact(doc, changedStepId, sectionId, variantId);
  if (!impact) return;
  for (const sid of impact.protectedManualIds) {
    const s = flow.steps.find((st) => st.id === sid);
    if (!s) continue;
    writeSectionState(
      flow,
      s,
      sectionId,
      {
        syncState: "needs_review",
        manualConfirmed: false,
        syncReason: `\u4E0A\u6E38\u7AD9\u9EDE\u5DF2\u8B8A\u66F4\uFF0C\u4FDD\u7559\u65E2\u6709\u4EBA\u5DE5\u6210\u679C\u4E26\u6A19\u793A\u5F85\u6838\u5C0D`
      },
      variantId
    );
  }
  for (const sid of impact.downstreamOfManualIds) {
    const s = flow.steps.find((st) => st.id === sid);
    if (!s) continue;
    writeSectionState(
      flow,
      s,
      sectionId,
      {
        syncState: "needs_review",
        syncReason: "\u4E0A\u6E38\u542B\u5F85\u6838\u5C0D\u4EBA\u5DE5\u7AD9\uFF0C\u6B64\u7AD9\u7D50\u679C\u5C1A\u672A\u78BA\u8A8D"
      },
      variantId
    );
  }
}
function applyFlowCommand(doc, cmd, provenance) {
  if (cmd.type === "flow.init") {
    const secId = cmd.sectionId?.trim() || nextUid("sec");
    const baseAbId = cmd.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id;
    const varId = nextUid("var");
    const flowId = nextUid("flow");
    const steps = [];
    if (cmd.seedFromCurrentArtboard && baseAbId) {
      const snap = extractSnapshotFromArtboard(doc, baseAbId);
      const stepId = nextUid("stp");
      steps.push({
        id: stepId,
        stepCode: cmd.initialStepCode?.trim() || "S010",
        name: cmd.initialStepName?.trim() || "Initial Profile",
        order: 1,
        category: "Baseline",
        keyStep: true,
        sections: {
          [secId]: {
            sectionId: secId,
            mode: "checkpoint",
            checkpoint: snap,
            syncState: "synced",
            syncReason: "\u7531\u65E2\u6709\u756B\u677F\u5EFA\u7ACB\u521D\u59CB\u57FA\u6E96\u7AD9"
          }
        }
      });
    }
    doc.processFlow = {
      id: flowId,
      name: cmd.name.trim() || `${doc.name} Flow`,
      product: cmd.product ? deepClone(cmd.product) : void 0,
      sections: [{ id: secId, name: cmd.sectionName?.trim() || "A\u2013A'", baseArtboardId: baseAbId }],
      activeSectionId: secId,
      variants: [
        {
          id: varId,
          name: "Baseline",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          stepOverrides: {}
        }
      ],
      activeVariantId: varId,
      activeStepId: steps[0]?.id ?? "final",
      viewPhase: "after",
      steps
    };
    return { ok: true, createdIds: [flowId, ...steps.map((s) => s.id)] };
  }
  if (cmd.type === "flow.import_steps") {
    let flow = ensureFlow(doc);
    if (!flow) {
      const initRes = applyFlowCommand(
        doc,
        { type: "flow.init", name: cmd.flowName || `${doc.name} Flow`, product: cmd.product },
        provenance
      );
      if (!initRes?.ok) return initRes;
      flow = doc.processFlow;
    }
    const diff = previewReimportSteps(flow.steps, cmd.rows, doc);
    const policy = cmd.unmatchedPolicy ?? (cmd.keepUnmatched === true ? "keep" : cmd.keepUnmatched === false ? "remove" : void 0);
    if (diff.removed.length > 0 && policy === void 0) {
      return {
        ok: false,
        code: "INVALID_COMMAND",
        reason: `\u91CD\u65B0\u532F\u5165\u6709 ${diff.removed.length} \u500B\u65E2\u6709\u7AD9\u9EDE\u672A\u5339\u914D\uFF08\u5176\u4E2D ${diff.removedWithWorkCount} \u7AD9\u542B\u5716\u9762\u3001\u898F\u683C\u3001\u91CF\u6E2C\u6216\u8B8A\u9AD4\u6210\u679C${diff.pendingPairingCount > 0 ? `\uFF0C\u53E6\u6709 ${diff.pendingPairingCount} \u5217\u5F85\u914D\u5C0D` : ""}\uFF09\uFF0C\u8ACB\u5148\u9810\u89BD\u5DEE\u7570\u4E26\u660E\u78BA\u6307\u5B9A\u4FDD\u7559 (keep) \u6216\u79FB\u9664 (remove)`
      };
    }
    const { createdIds, affectedIds, warnings: extraWarnings } = applyReimportDiffToFlow(
      flow,
      doc,
      diff,
      policy ?? "keep",
      cmd.defaultMode ?? "pending"
    );
    if (cmd.sourceFile) {
      flow.sourceFile = {
        name: cmd.sourceFile.name,
        sheet: cmd.sourceFile.sheet,
        importedAt: (/* @__PURE__ */ new Date()).toISOString(),
        rowCount: cmd.rows.length
      };
    }
    return { ok: true, createdIds, affectedIds, warnings: extraWarnings.length ? extraWarnings : void 0 };
  }
  if (cmd.type === "flow.step_update") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const step = flow.steps.find((s) => s.id === cmd.stepId);
    if (!step) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${cmd.stepId}`, targetId: cmd.stepId };
    if (cmd.stepCode !== void 0 && cmd.stepCode.trim()) step.stepCode = cmd.stepCode.trim();
    if (cmd.name !== void 0 && cmd.name.trim()) step.name = cmd.name.trim();
    if (cmd.category !== void 0) step.category = cmd.category.trim() || void 0;
    if (cmd.keyStep !== void 0) step.keyStep = cmd.keyStep;
    if (cmd.note !== void 0) {
      const secId = cmd.sectionId ?? flow.activeSectionId;
      writeSectionState(flow, step, secId, { note: cmd.note }, cmd.variantId);
    }
    return { ok: true, affectedIds: [step.id] };
  }
  if (cmd.type === "flow.step_add") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const id = cmd.id?.trim() || nextUid("stp");
    if (flow.steps.some((s) => s.id === id)) {
      return { ok: false, code: "DUPLICATE_ID", reason: `\u7AD9\u9EDE\u8B58\u5225\u78BC ${id} \u5DF2\u5B58\u5728`, targetId: id };
    }
    const secId = cmd.sectionId ?? flow.activeSectionId;
    const sorted = [...flow.steps].sort((a, b) => a.order - b.order);
    let insertIdx = sorted.length;
    if (cmd.insertAfterStepId) {
      const idx = sorted.findIndex((s) => s.id === cmd.insertAfterStepId);
      if (idx >= 0) insertIdx = idx + 1;
    } else if (cmd.insertAtIndex !== void 0) {
      insertIdx = Math.max(0, Math.min(sorted.length, cmd.insertAtIndex));
    }
    const mode = cmd.mode ?? "pending";
    const step = {
      id,
      sourceKey: cmd.sourceKey,
      stepCode: cmd.stepCode.trim() || `S${String((insertIdx + 1) * 10).padStart(3, "0")}`,
      name: cmd.name.trim() || "New Step",
      order: insertIdx + 1,
      category: cmd.category,
      keyStep: cmd.keyStep,
      rawParams: cmd.rawParams ? deepClone(cmd.rawParams) : void 0,
      rawUnit: cmd.rawUnit,
      sections: {
        [secId]: {
          sectionId: secId,
          mode,
          commands: cmd.commands ? deepClone(cmd.commands) : void 0,
          checkpoint: cmd.checkpoint ? deepClone(cmd.checkpoint) : void 0,
          upstreamStepIds: cmd.upstreamStepIds ? [...cmd.upstreamStepIds] : void 0,
          independentBranch: cmd.independentBranch,
          syncState: mode === "pending" ? "pending" : "synced"
        }
      }
    };
    sorted.splice(insertIdx, 0, step);
    sorted.forEach((s, idx) => {
      s.order = idx + 1;
    });
    flow.steps = sorted;
    const cycle = hasStepDependencyCycle(flow.steps, secId, getActiveVariant(flow));
    if (cycle) return { ok: false, code: "INVALID_COMMAND", reason: `\u7AD9\u9EDE\u4F9D\u8CF4\u5B58\u5728\u5FAA\u74B0\uFF1A${cycle.join(" \u2192 ")}`, targetId: id };
    markDownstreamNeedsReview(doc, id, secId);
    return { ok: true, createdIds: [id] };
  }
  if (cmd.type === "flow.step_delete") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const idx = flow.steps.findIndex((s) => s.id === cmd.stepId);
    if (idx < 0) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${cmd.stepId}`, targetId: cmd.stepId };
    flow.steps.splice(idx, 1);
    flow.steps.sort((a, b) => a.order - b.order).forEach((s, i) => {
      s.order = i + 1;
    });
    for (const v of flow.variants) delete v.stepOverrides[cmd.stepId];
    if (flow.activeStepId === cmd.stepId) flow.activeStepId = flow.steps[Math.max(0, idx - 1)]?.id ?? "final";
    return { ok: true, affectedIds: [cmd.stepId] };
  }
  if (cmd.type === "flow.step_reorder") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const sorted = [...flow.steps].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((s) => s.id === cmd.stepId);
    if (fromIdx < 0) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${cmd.stepId}`, targetId: cmd.stepId };
    const [moved] = sorted.splice(fromIdx, 1);
    const toIdx = Math.max(0, Math.min(sorted.length, cmd.targetIndex));
    sorted.splice(toIdx, 0, moved);
    sorted.forEach((s, i) => {
      s.order = i + 1;
    });
    flow.steps = sorted;
    markDownstreamNeedsReview(doc, moved.id, flow.activeSectionId);
    return { ok: true, affectedIds: [moved.id] };
  }
  if (cmd.type === "flow.step_set_mode") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const secId = cmd.sectionId ?? flow.activeSectionId;
    const affected = [];
    for (const stepId of cmd.stepIds) {
      const step = flow.steps.find((s) => s.id === stepId);
      if (!step) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${stepId}`, targetId: stepId };
      const patch = {
        mode: cmd.mode,
        syncState: cmd.mode === "pending" ? "pending" : "synced",
        syncReason: cmd.reason,
        manualConfirmed: cmd.mode === "manual_override" ? true : void 0
      };
      if (cmd.checkpoint) patch.checkpoint = deepClone(cmd.checkpoint);
      if (cmd.commands) patch.commands = deepClone(cmd.commands);
      if (cmd.upstreamStepIds !== void 0) patch.upstreamStepIds = [...cmd.upstreamStepIds];
      if (cmd.independentBranch !== void 0) patch.independentBranch = cmd.independentBranch;
      writeSectionState(flow, step, secId, patch, cmd.variantId);
      affected.push(stepId);
    }
    const cycle = hasStepDependencyCycle(flow.steps, secId, getActiveVariant(flow, cmd.variantId));
    if (cycle) return { ok: false, code: "INVALID_COMMAND", reason: `\u7AD9\u9EDE\u4F9D\u8CF4\u5B58\u5728\u5FAA\u74B0\uFF1A${cycle.join(" \u2192 ")}` };
    if (affected.length) markDownstreamNeedsReview(doc, affected[0], secId, cmd.variantId);
    return { ok: true, affectedIds: affected };
  }
  if (cmd.type === "flow.step_set_commands") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const step = flow.steps.find((s) => s.id === cmd.stepId);
    if (!step) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${cmd.stepId}`, targetId: cmd.stepId };
    const secId = cmd.sectionId ?? flow.activeSectionId;
    writeSectionState(
      flow,
      step,
      secId,
      {
        mode: "delta_commands",
        commands: deepClone(cmd.commands),
        syncState: "synced",
        syncReason: void 0
      },
      cmd.variantId
    );
    markDownstreamNeedsReview(doc, step.id, secId, cmd.variantId);
    return { ok: true, affectedIds: [step.id] };
  }
  if (cmd.type === "flow.section_add") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const id = cmd.id?.trim() || nextUid("sec");
    if (flow.sections.some((s) => s.id === id)) {
      return { ok: false, code: "DUPLICATE_ID", reason: `\u5207\u9762 ${id} \u5DF2\u5B58\u5728`, targetId: id };
    }
    flow.sections.push({
      id,
      name: cmd.name.trim() || `Section ${flow.sections.length + 1}`,
      label: cmd.label,
      baseArtboardId: cmd.baseArtboardId ?? doc.activeArtboardId
    });
    return { ok: true, createdIds: [id] };
  }
  if (cmd.type === "flow.variant_create") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    const id = cmd.id?.trim() || nextUid("var");
    if (flow.variants.some((v) => v.id === id)) {
      return { ok: false, code: "DUPLICATE_ID", reason: `\u65B9\u6848 ${id} \u5DF2\u5B58\u5728`, targetId: id };
    }
    const base = getActiveVariant(flow, cmd.baseVariantId);
    flow.variants.push({
      id,
      name: cmd.name.trim() || `Exp ${flow.variants.length}`,
      baseVariantId: base?.id,
      baseRevisionNote: cmd.baseRevisionNote,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      // Deep clone base overrides so modifying the new variant NEVER contaminates the source variant!
      stepOverrides: base ? deepClone(base.stepOverrides) : {}
    });
    if (cmd.activate !== false) flow.activeVariantId = id;
    return { ok: true, createdIds: [id] };
  }
  if (cmd.type === "flow.set_active") {
    const flow = ensureFlow(doc);
    if (!flow) return { ok: false, code: "NOT_FOUND", reason: "\u6B64\u6587\u4EF6\u5C1A\u672A\u5EFA\u7ACB\u88FD\u7A0B Flow" };
    if (cmd.sectionId) {
      if (!flow.sections.some((s) => s.id === cmd.sectionId)) {
        return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u5207\u9762 ${cmd.sectionId}` };
      }
      flow.activeSectionId = cmd.sectionId;
    }
    if (cmd.variantId) {
      if (!flow.variants.some((v) => v.id === cmd.variantId)) {
        return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u5BE6\u9A57\u65B9\u6848 ${cmd.variantId}` };
      }
      flow.activeVariantId = cmd.variantId;
    }
    if (cmd.stepId) {
      if (cmd.stepId !== "final" && !flow.steps.some((s) => s.id === cmd.stepId)) {
        return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7AD9\u9EDE ${cmd.stepId}` };
      }
      flow.activeStepId = cmd.stepId;
    }
    if (cmd.viewPhase) flow.viewPhase = cmd.viewPhase;
    return { ok: true, affectedIds: [flow.id] };
  }
  if (cmd.type === "design_check.upsert") {
    if (provenance === "ai_candidate") {
      return { ok: false, code: "PROVENANCE_PROTECTED", reason: "AI \u4E0D\u53EF\u81EA\u52D5\u65B0\u589E\u6216\u6539\u5BEB\u8A2D\u8A08\u898F\u683C\u6AA2\u67E5\u754C\u9650\uFF08HD-24\uFF09" };
    }
    const r = cmd.rule;
    const ruleErr = validateDesignSpecRule(r);
    if (ruleErr) {
      const code = r.min !== void 0 && r.max !== void 0 && r.min > r.max ? "SPEC_RANGE_INVALID" : "INVALID_COMMAND";
      return { ok: false, code, reason: ruleErr };
    }
    if (!doc.designChecks) doc.designChecks = [];
    const id = r.id?.trim() || nextUid("dchk");
    const entry = { ...deepClone(r), id, enabled: r.enabled !== false };
    const idx = doc.designChecks.findIndex((x) => x.id === id);
    if (idx >= 0) {
      doc.designChecks[idx] = entry;
      return { ok: true, affectedIds: [id] };
    }
    doc.designChecks.push(entry);
    return { ok: true, createdIds: [id] };
  }
  if (cmd.type === "design_check.delete") {
    if (provenance === "ai_candidate") {
      return { ok: false, code: "PROVENANCE_PROTECTED", reason: "AI \u4E0D\u53EF\u522A\u9664\u8A2D\u8A08\u898F\u683C\u6AA2\u67E5\u898F\u5247\uFF08HD-24\uFF09" };
    }
    if (!doc.designChecks) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u898F\u683C\u898F\u5247 ${cmd.ruleId}` };
    const idx = doc.designChecks.findIndex((x) => x.id === cmd.ruleId);
    if (idx < 0) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u898F\u683C\u898F\u5247 ${cmd.ruleId}`, targetId: cmd.ruleId };
    doc.designChecks.splice(idx, 1);
    return { ok: true, affectedIds: [cmd.ruleId] };
  }
  return null;
}

// src/features/profile/process/stepBridge.ts
function isCanvasStepEditCommand(cmd) {
  return cmd.type.startsWith("node.") || cmd.type === "trench.remove_film_region" || cmd.type.startsWith("spec.") || cmd.type === "dim.assign_group" || cmd.type === "dim.auto_generate" || cmd.type === "module.insert" || cmd.type === "module.set_override" || cmd.type === "module.clear_override" || cmd.type === "module.upgrade_instance" || cmd.type === "component.insert" || cmd.type === "doc.auto_tidy";
}
function isMultiIdGeneratorCommand(cmd) {
  return cmd.type === "node.duplicate" || cmd.type === "node.array_horizontal" || cmd.type === "node.mirror_horizontal" || cmd.type === "node.boolean" || cmd.type === "dim.auto_generate" || cmd.type === "component.insert" || cmd.type === "module.insert";
}
function coalesceStepCommands(existing, incoming) {
  const out = deepClone(existing);
  for (const cmd of incoming) {
    const last = out[out.length - 1];
    if (last && last.type === "node.update" && cmd.type === "node.update" && last.id === cmd.id) {
      last.patch = { ...last.patch, ...deepClone(cmd.patch) };
      continue;
    }
    if (last && last.type === "spec.set" && cmd.type === "spec.set" && last.nodeId === cmd.nodeId && last.paramKey === cmd.paramKey && last.spec !== null && cmd.spec !== null) {
      last.spec = { ...last.spec, ...deepClone(cmd.spec) };
      continue;
    }
    out.push(deepClone(cmd));
  }
  return out;
}
function projectSnapshotOntoArtboard(doc, artboardId, snap) {
  const ab = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0];
  if (!ab) return;
  const otherArtboardNodeIds = /* @__PURE__ */ new Set();
  for (const other of doc.artboards) {
    if (other.id === ab.id) continue;
    for (const nid of other.nodeIds) otherArtboardNodeIds.add(nid);
  }
  const oldAbNodeIds = new Set(ab.nodeIds);
  for (const oldId of oldAbNodeIds) {
    if (!otherArtboardNodeIds.has(oldId)) {
      delete doc.nodes[oldId];
    }
  }
  for (const [nid, n] of Object.entries(snap.nodes)) {
    doc.nodes[nid] = deepClone(n);
  }
  ab.nodeIds = [...snap.nodeIds];
  const keptBindings = doc.bindings.filter(
    (b) => !oldAbNodeIds.has(b.sourceId) && !oldAbNodeIds.has(b.targetId)
  );
  doc.bindings = [...keptBindings, ...deepClone(snap.bindings)];
}
function projectFlowActiveStepOnDoc(doc, replayFn) {
  const flow = doc.processFlow;
  if (!flow) return;
  const tl = resolveProcessTimeline(doc, replayFn, flow.activeSectionId, flow.activeVariantId);
  if (!tl) return;
  const secDef = flow.sections.find((s) => s.id === flow.activeSectionId);
  const abId = secDef?.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id;
  if (!abId) return;
  let snap = tl.finalView.snapshot;
  if (flow.activeStepId !== "final") {
    const st = tl.byStepId[flow.activeStepId];
    if (st) {
      snap = flow.viewPhase === "before" ? st.before : st.after;
    }
  }
  projectSnapshotOntoArtboard(doc, abId, snap);
}
function recordExecutedStepCommand(cmd, createdIds, preNodeIds, working, baseAbId, out) {
  if ((cmd.type === "node.group" || cmd.type === "node.create_group") && createdIds?.[0]) {
    out.push({ ...deepClone(cmd), id: createdIds[0] });
    return;
  }
  if (preNodeIds && isMultiIdGeneratorCommand(cmd)) {
    const postAb = working.artboards.find((a) => a.id === baseAbId) ?? working.artboards[0];
    if (!postAb) return;
    const postSet = new Set(postAb.nodeIds);
    const removedIds = [...preNodeIds].filter((id) => !postSet.has(id));
    if (removedIds.length) out.push({ type: "node.delete", ids: removedIds });
    for (const nid of postAb.nodeIds) {
      if (!preNodeIds.has(nid) && working.nodes[nid]) {
        out.push({ type: "node.add", node: deepClone(working.nodes[nid]), artboardId: baseAbId });
      }
    }
    return;
  }
  out.push(deepClone(cmd));
}
function checkLiveFlowEditGuard(doc, cmd) {
  const flow = doc.processFlow;
  if (!flow || !isCanvasStepEditCommand(cmd)) return { trackForStep: false, target: null };
  const secDef = flow.sections.find((s) => s.id === flow.activeSectionId);
  const baseAbId = secDef?.baseArtboardId ?? doc.activeArtboardId;
  const cmdAbId = "artboardId" in cmd && typeof cmd.artboardId === "string" ? cmd.artboardId : doc.activeArtboardId;
  if (cmdAbId !== baseAbId) return { trackForStep: false, target: null };
  if (flow.activeStepId === "final") {
    return {
      trackForStep: false,
      target: null,
      error: { ok: false, code: "INVALID_COMMAND", reason: "Final \u70BA\u884D\u751F\u7D50\u679C\u6AA2\u8996\uFF0C\u8ACB\u5148\u5207\u63DB\u81F3\u6307\u5B9A\u88FD\u7A0B\u7AD9\u7684\u300C\u51FA\u7AD9\u300D\u72C0\u614B\u518D\u9032\u884C\u7DE8\u8F2F" }
    };
  }
  if (flow.viewPhase === "before") {
    return {
      trackForStep: false,
      target: null,
      error: { ok: false, code: "INVALID_COMMAND", reason: "\u76EE\u524D\u70BA\u300C\u9032\u7AD9\u300D\u552F\u8B80\u6AA2\u8996\uFF0C\u8ACB\u5207\u63DB\u81F3\u300C\u51FA\u7AD9\u300D\u72C0\u614B\u518D\u9032\u884C\u7DE8\u8F2F" }
    };
  }
  const activeVar = getActiveVariant(flow);
  return {
    trackForStep: true,
    target: {
      stepId: flow.activeStepId,
      sectionId: flow.activeSectionId,
      variantId: activeVar?.id ?? flow.activeVariantId,
      baseAbId
    }
  };
}
function persistCanvasEditsToTarget(working, target, recordedStepCmds) {
  const flow = working.processFlow;
  if (!flow || recordedStepCmds.length === 0) return false;
  const step = flow.steps.find((s) => s.id === target.stepId);
  if (!step) return false;
  const activeVar = getActiveVariant(flow, target.variantId);
  const curState = getEffectiveSectionState(step, target.sectionId, activeVar);
  if (curState.mode === "checkpoint" || curState.mode === "manual_override") {
    const updatedSnap = extractSnapshotFromArtboard(working, target.baseAbId);
    writeSectionState(
      flow,
      step,
      target.sectionId,
      {
        mode: curState.mode,
        checkpoint: updatedSnap,
        syncState: "synced",
        syncReason: void 0,
        manualConfirmed: curState.mode === "manual_override" ? true : void 0
      },
      activeVar?.id
    );
  } else {
    const existingCmds = curState.mode === "delta_commands" ? curState.commands ?? [] : [];
    const nextCmds = coalesceStepCommands(existingCmds, recordedStepCmds);
    writeSectionState(
      flow,
      step,
      target.sectionId,
      {
        mode: "delta_commands",
        commands: nextCmds,
        syncState: "synced",
        syncReason: void 0
      },
      activeVar?.id
    );
  }
  markDownstreamNeedsReview(working, step.id, target.sectionId, activeVar?.id);
  return true;
}

// src/features/profile/commands/bus.ts
function applySingleCommand(doc, cmd, provenance) {
  const guardErr = checkAiCommandGuard(doc, cmd, provenance);
  if (guardErr) return guardErr;
  if (provenance === "ai_candidate") {
    const reason = aiRestriction(doc, cmd);
    if (reason) return { ok: false, code: "PROVENANCE_PROTECTED", reason };
  }
  const ab = getActiveArtboard(doc);
  if (cmd.type === "doc.rename") {
    doc.name = cmd.name.trim() || doc.name;
    return { ok: true };
  }
  if (cmd.type === "doc.set_scale_mode") {
    getActiveArtboard(doc, cmd.artboardId).scaleMode = cmd.scaleMode;
    return { ok: true };
  }
  if (cmd.type === "style.set_publication") {
    doc.pubStyle = cmd.preset;
    return { ok: true };
  }
  if (cmd.type === "doc.create_artboard") {
    const src = cmd.copyFromId ? doc.artboards.find((a) => a.id === cmd.copyFromId) : null;
    if (cmd.copyFromId && !src) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u8981\u8907\u88FD\u7684\u4F86\u6E90\u756B\u677F" };
    const newAbId = nextUid("ab");
    const newIds = [];
    if (src) {
      const srcNodes = src.nodeIds.map((nid) => doc.nodes[nid]).filter((n) => Boolean(n));
      const cloned = cloneSubgraph(srcNodes, doc.bindings);
      for (const copy of cloned.nodes) {
        doc.nodes[copy.id] = copy;
        newIds.push(copy.id);
      }
      doc.bindings.push(...cloned.bindings);
    }
    doc.artboards.push({
      id: newAbId,
      name: cmd.name,
      subtitle: src?.subtitle ?? "",
      width: src?.width ?? 840,
      height: src?.height ?? 520,
      scaleMode: cmd.scaleMode ?? src?.scaleMode ?? "schematic",
      calibration: src?.calibration ? deepClone(src.calibration) : void 0,
      referenceImage: src?.referenceImage ? deepClone(src.referenceImage) : void 0,
      nodeIds: newIds
    });
    doc.activeArtboardId = newAbId;
    return { ok: true, createdIds: [newAbId] };
  }
  if (cmd.type === "doc.rename_artboard") {
    const target = doc.artboards.find((a) => a.id === cmd.artboardId);
    if (!target) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u756B\u677F" };
    if (cmd.name.trim()) target.name = cmd.name.trim();
    if (cmd.subtitle !== void 0) target.subtitle = cmd.subtitle;
    return { ok: true, affectedIds: [target.id] };
  }
  if (cmd.type === "doc.delete_artboard") {
    if (doc.artboards.length <= 1) return { ok: false, code: "INVALID_COMMAND", reason: "\u81F3\u5C11\u9700\u4FDD\u7559\u4E00\u500B\u756B\u677F\uFF0C\u7121\u6CD5\u522A\u9664\u6700\u5F8C\u756B\u677F" };
    const idx = doc.artboards.findIndex((a) => a.id === cmd.artboardId);
    if (idx < 0) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u756B\u677F" };
    const removed = doc.artboards[idx];
    const removedSet = new Set(removed.nodeIds);
    for (const nid of removed.nodeIds) delete doc.nodes[nid];
    doc.bindings = doc.bindings.filter((b) => !removedSet.has(b.sourceId) && !removedSet.has(b.targetId));
    doc.artboards.splice(idx, 1);
    if (doc.activeArtboardId === removed.id) doc.activeArtboardId = doc.artboards[Math.max(0, idx - 1)].id;
    return { ok: true, affectedIds: [removed.id] };
  }
  if (cmd.type === "doc.auto_tidy") return applyAutoTidy(doc, cmd.artboardId);
  const refResult = applyReference(doc, cmd);
  if (refResult) return refResult;
  if (cmd.type === "node.add") {
    if (cmd.artboardId && !doc.artboards.some((a) => a.id === cmd.artboardId)) {
      return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u6307\u5B9A\u756B\u677F ${cmd.artboardId}`, targetId: cmd.artboardId };
    }
    if (!cmd.node.id || doc.nodes[cmd.node.id]) {
      return { ok: false, code: "DUPLICATE_ID", reason: `\u7BC0\u9EDE ID\u300C${cmd.node.id}\u300D\u7121\u6548\u6216\u5DF2\u5B58\u5728`, targetId: cmd.node.id };
    }
    const resolvedProv = provenance === "ai_candidate" ? { source: "ai_candidate", note: cmd.node.provenance?.note, updatedAt: (/* @__PURE__ */ new Date()).toISOString() } : cmd.node.provenance ?? { source: provenance, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
    const node = {
      ...deepClone(cmd.node),
      provenance: resolvedProv
    };
    const check = validateNodeGeometry(node);
    if (!check.ok) return check;
    doc.nodes[node.id] = node;
    getActiveArtboard(doc, cmd.artboardId).nodeIds.push(node.id);
    return { ok: true, createdIds: [node.id] };
  }
  if (cmd.type === "node.update") {
    const cur = doc.nodes[cmd.id];
    if (!cur) return { ok: false, code: "NOT_FOUND", reason: `\u627E\u4E0D\u5230\u7BC0\u9EDE ${cmd.id}`, targetId: cmd.id };
    if (cur.locked && cmd.patch.locked === void 0) {
      return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${cur.name}\u300D\u5DF2\u9396\u5B9A`, targetId: cmd.id };
    }
    const next = { ...cur, ...cmd.patch };
    if (provenance === "ai_candidate") {
      if (next.moduleRef) {
        const overrides = { ...next.moduleRef.overrides };
        for (const [key, value] of Object.entries(cmd.patch)) {
          const param = key === "w" ? "width" : key === "h" && next.type === "trench" ? "depth" : key;
          overrides[param] = value;
        }
        next.moduleRef = { ...next.moduleRef, overrides };
      }
      next.provenance = { source: "ai_candidate", note: cmd.patch.provenance?.note ?? cur.provenance?.note, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
    }
    const check = validateNodeGeometry(next);
    if (!check.ok) return check;
    doc.nodes[cmd.id] = next;
    if (next.type === "dimension") {
      const dp = cmd.patch;
      if (dp.label !== void 0 && dp.manualLabelText === void 0) next.manualLabelText = true;
      if (dp.dimNumber !== void 0 && dp.manualNumber === void 0) next.manualNumber = true;
      refreshDimensionNodeLabel(doc, next);
    } else {
      syncDimensionsForNodes(doc, [cmd.id]);
    }
    return { ok: true, affectedIds: [cmd.id] };
  }
  if (cmd.type === "node.delete") {
    const deleted = [];
    for (const id of cmd.ids) {
      const n = doc.nodes[id];
      if (!n) continue;
      if (n.locked) {
        if (provenance === "ai_candidate") return { ok: false, code: "LOCKED", reason: `\u7BC0\u9EDE\u300C${n.name}\u300D\u5DF2\u9396\u5B9A`, targetId: id };
        continue;
      }
      if (n.type === "group") n.childIds.forEach((cid) => {
        if (doc.nodes[cid]) doc.nodes[cid].parentId = null;
      });
      if (n.parentId && doc.nodes[n.parentId]?.type === "group") {
        const p = doc.nodes[n.parentId];
        p.childIds = p.childIds.filter((c) => c !== id);
      }
      delete doc.nodes[id];
      for (const board of doc.artboards) board.nodeIds = board.nodeIds.filter((x) => x !== id);
      deleted.push(id);
    }
    if (deleted.length) {
      const delSet = new Set(deleted);
      doc.bindings = doc.bindings.filter((b) => !delSet.has(b.sourceId) && !delSet.has(b.targetId));
      detachDimensionsForRemovedTargets(doc, deleted, "\u76EE\u6A19\u7D50\u69CB\u5DF2\u522A\u9664");
    }
    return { ok: true, affectedIds: deleted };
  }
  if (cmd.type === "node.duplicate") {
    const dx = cmd.offsetX ?? 24;
    const dy = cmd.offsetY ?? 18;
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids);
    const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
      const copy = shiftNode(orig, dx, dy);
      copy.name = `${orig.name} \u8907\u88FD`;
      return copy;
    });
    const created = [];
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy;
      ab.nodeIds.push(copy.id);
      created.push(copy.id);
    }
    doc.bindings.push(...cloned.bindings);
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created);
    return { ok: true, createdIds: created };
  }
  if (cmd.type === "node.array_horizontal") {
    const count = Math.max(1, Math.min(20, Math.round(cmd.count)));
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids);
    const created = [];
    for (let i = 1; i <= count; i++) {
      const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
        const copy = shiftNode(orig, cmd.pitch * i, 0);
        copy.roleTag = `Array #${i + 1}`;
        return copy;
      });
      for (const copy of cloned.nodes) {
        doc.nodes[copy.id] = copy;
        ab.nodeIds.push(copy.id);
        created.push(copy.id);
      }
      doc.bindings.push(...cloned.bindings);
    }
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created);
    return { ok: true, createdIds: created };
  }
  if (cmd.type === "node.mirror_horizontal") {
    const axis = cmd.axisX ?? ab.width / 2;
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids);
    const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
      const mirrored = mirrorNodeX(orig, axis);
      mirrored.roleTag = "Mirrored";
      return mirrored;
    });
    const created = [];
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy;
      ab.nodeIds.push(copy.id);
      created.push(copy.id);
    }
    doc.bindings.push(...cloned.bindings);
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created);
    return { ok: true, createdIds: created };
  }
  if (cmd.type === "node.group") {
    const validIds = cmd.ids.filter((id) => Boolean(doc.nodes[id]));
    if (validIds.length < 2) return { ok: false, code: "INVALID_COMMAND", reason: "\u5EFA\u7ACB\u7FA4\u7D44\u81F3\u5C11\u9700\u8981\u9078\u53D6 2 \u500B\u7269\u4EF6" };
    const gid = cmd.id?.trim() || nextUid("grp");
    if (doc.nodes[gid]) return { ok: false, code: "DUPLICATE_ID", reason: `\u7FA4\u7D44 ID\u300C${gid}\u300D\u5DF2\u5B58\u5728`, targetId: gid };
    doc.nodes[gid] = {
      id: gid,
      type: "group",
      name: cmd.name ?? `\u5143\u4EF6\u7FA4\u7D44 (${validIds.length})`,
      childIds: validIds,
      visible: true,
      locked: false,
      provenance: { source: provenance }
    };
    validIds.forEach((cid) => {
      doc.nodes[cid].parentId = gid;
    });
    ab.nodeIds.push(gid);
    return { ok: true, createdIds: [gid] };
  }
  if (cmd.type === "node.create_group") {
    const gid = cmd.id?.trim() || nextUid("grp");
    if (doc.nodes[gid]) return { ok: false, code: "DUPLICATE_ID", reason: `\u7FA4\u7D44 ID\u300C${gid}\u300D\u5DF2\u5B58\u5728`, targetId: gid };
    doc.nodes[gid] = {
      id: gid,
      type: "group",
      name: cmd.name ?? "\u7A7A\u767D\u7FA4\u7D44\u8CC7\u6599\u593E",
      childIds: [],
      collapsed: false,
      visible: true,
      locked: false,
      provenance: { source: provenance }
    };
    getActiveArtboard(doc, cmd.artboardId).nodeIds.push(gid);
    return { ok: true, createdIds: [gid] };
  }
  if (cmd.type === "node.ungroup") {
    const grp = doc.nodes[cmd.groupId];
    if (!grp || grp.type !== "group") return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u7FA4\u7D44" };
    grp.childIds.forEach((cid) => {
      if (doc.nodes[cid]) doc.nodes[cid].parentId = null;
    });
    delete doc.nodes[cmd.groupId];
    ab.nodeIds = ab.nodeIds.filter((x) => x !== cmd.groupId);
    return { ok: true, affectedIds: grp.childIds };
  }
  if (cmd.type === "node.set_parent") {
    const node = doc.nodes[cmd.id];
    if (!node) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u7BC0\u9EDE" };
    if (cmd.parentId === cmd.id) return { ok: false, code: "INVALID_COMMAND", reason: "\u7BC0\u9EDE\u4E0D\u53EF\u5C07\u81EA\u5DF1\u8A2D\u70BA\u7FA4\u7D44\u7236\u5C64" };
    if (cmd.parentId) {
      const targetGrp = doc.nodes[cmd.parentId];
      if (!targetGrp || targetGrp.type !== "group") return { ok: false, code: "INVALID_COMMAND", reason: "\u76EE\u6A19\u7236\u5C64\u5FC5\u9808\u70BA\u7FA4\u7D44\u8CC7\u6599\u593E" };
      if (isDescendantOf(doc, cmd.parentId, cmd.id)) return { ok: false, code: "INVALID_COMMAND", reason: "\u5075\u6E2C\u5230\u5FAA\u74B0\u7FA4\u7D44\u5D4C\u5957\uFF0C\u5DF2\u6514\u622A" };
    }
    if (node.parentId && doc.nodes[node.parentId]?.type === "group") {
      const oldG = doc.nodes[node.parentId];
      oldG.childIds = oldG.childIds.filter((c) => c !== cmd.id);
    }
    node.parentId = cmd.parentId;
    if (cmd.parentId) {
      const newG = doc.nodes[cmd.parentId];
      if (!newG.childIds.includes(cmd.id)) newG.childIds.push(cmd.id);
    }
    return { ok: true, affectedIds: [cmd.id] };
  }
  if (cmd.type === "node.reorder") {
    const targetAb = getActiveArtboard(doc, cmd.artboardId);
    const curIdx = targetAb.nodeIds.indexOf(cmd.id);
    if (curIdx < 0) return { ok: false, code: "NOT_FOUND", reason: "\u756B\u677F\u4E2D\u627E\u4E0D\u5230\u6307\u5B9A\u7BC0\u9EDE" };
    const clamped = Math.max(0, Math.min(targetAb.nodeIds.length - 1, cmd.targetIndex));
    targetAb.nodeIds.splice(curIdx, 1);
    targetAb.nodeIds.splice(clamped, 0, cmd.id);
    return { ok: true, affectedIds: [cmd.id] };
  }
  if (cmd.type === "node.z_order") return applyZOrder(getActiveArtboard(doc, cmd.artboardId), cmd.ids, cmd.direction);
  if (cmd.type === "node.boolean") {
    const res = applyBooleanOp(doc, cmd.ids, cmd.op, provenance);
    if (res.ok && res.affectedIds?.length) detachDimensionsForRemovedTargets(doc, res.affectedIds, "\u76EE\u6A19\u5DF2\u57F7\u884C\u5E03\u6797\u904B\u7B97\u66FF\u63DB");
    return res;
  }
  if (cmd.type === "node.convert_to_path") {
    const cur = doc.nodes[cmd.id];
    if (!cur) return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u7BC0\u9EDE" };
    const converted = convertNodeToPath(cur);
    if (!converted) return { ok: false, code: "INVALID_COMMAND", reason: "\u6B64\u985E\u578B\u7BC0\u9EDE\u7121\u6CD5\u8F49\u70BA\u81EA\u7531\u8DEF\u5F91" };
    doc.nodes[cmd.id] = converted;
    detachParametricDimensionsOnConvert(doc, cmd.id);
    return { ok: true, affectedIds: [cmd.id] };
  }
  if (cmd.type === "trench.remove_film_region") {
    const cur = doc.nodes[cmd.id];
    if (!cur || cur.type !== "trench") return { ok: false, code: "NOT_FOUND", reason: "\u627E\u4E0D\u5230\u6307\u5B9A\u6E9D\u69FD" };
    const next = { ...cur, bottomEtch: cmd.region === "bottom", removedFilmRegions: cmd.region === "bottom" ? ["bottom"] : [] };
    const check = validateNodeGeometry(next);
    if (!check.ok) return check;
    doc.nodes[cmd.id] = next;
    syncDimensionsForNodes(doc, [cmd.id]);
    return { ok: true, affectedIds: [cmd.id] };
  }
  if (cmd.type === "node.align") {
    const res = applyAlignment(doc, cmd.ids, cmd.mode);
    if (res.ok && res.affectedIds?.length) syncDimensionsForNodes(doc, res.affectedIds);
    return res;
  }
  const compRes = applyComponentCommand(doc, cmd, provenance);
  if (compRes) return compRes;
  const wave2Res = applyWave2Command(doc, cmd, provenance);
  if (wave2Res) return wave2Res;
  const dimRes = applyDimensionCommand(doc, cmd, provenance);
  if (dimRes) return dimRes;
  const flowRes = applyFlowCommand(doc, cmd, provenance);
  if (flowRes) return flowRes;
  return { ok: false, code: "INVALID_COMMAND", reason: "\u672A\u652F\u63F4\u7684\u547D\u4EE4\u985E\u578B" };
}
function replayMiniDocWithBus(mini, _abId, cmds) {
  const b = new ProfileCommandBus(mini);
  const r = b.dispatchBatch(cmds, { skipHistory: true });
  return r.ok ? { ok: true, doc: b.getDocument() } : { ok: false, reason: r.reason };
}
var ProfileCommandBus = class {
  doc;
  undoStack = [];
  redoStack = [];
  dirtyFlag = false;
  constructor(initialDoc) {
    this.doc = deepClone(initialDoc);
  }
  getDocument() {
    return this.doc;
  }
  isDirty() {
    return this.dirtyFlag;
  }
  markSaved() {
    this.dirtyFlag = false;
  }
  canUndo() {
    return this.undoStack.length > 0;
  }
  canRedo() {
    return this.redoStack.length > 0;
  }
  replaceDocument(nextDoc, dirty = false) {
    this.doc = deepClone(nextDoc);
    if (this.doc.processFlow) projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus);
    this.undoStack = [];
    this.redoStack = [];
    this.dirtyFlag = dirty;
  }
  applySavedDocument(nextDoc) {
    const snapshot = deepClone(this.doc);
    this.doc = deepClone(nextDoc);
    if (this.doc.processFlow) projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus);
    this.recordUndo(snapshot);
    this.dirtyFlag = false;
  }
  recordUndo(snapshot) {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.redoStack = [];
  }
  setActiveArtboard(id) {
    if (!this.doc.artboards.some((a) => a.id === id)) return false;
    if (this.doc.activeArtboardId === id) return true;
    this.doc = { ...this.doc, activeArtboardId: id };
    return true;
  }
  setFlowView(patch) {
    const flow = this.doc.processFlow;
    if (!flow) return false;
    if (patch.sectionId && !flow.sections.some((s) => s.id === patch.sectionId)) return false;
    if (patch.variantId && !flow.variants.some((v) => v.id === patch.variantId)) return false;
    if (patch.stepId && patch.stepId !== "final" && !flow.steps.some((s) => s.id === patch.stepId)) return false;
    if (patch.sectionId) flow.activeSectionId = patch.sectionId;
    if (patch.variantId) flow.activeVariantId = patch.variantId;
    if (patch.stepId) flow.activeStepId = patch.stepId;
    if (patch.viewPhase) flow.viewPhase = patch.viewPhase;
    projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus);
    this.doc = { ...this.doc };
    return true;
  }
  dispatch(cmd, opts = {}) {
    return this.dispatchBatch([cmd], opts);
  }
  dispatchBatch(cmds, opts = {}) {
    if (opts.seed !== void 0) {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(opts.seed)) return { ok: false, code: "INVALID_COMMAND", reason: "\u7121\u6548\u7684\u91CD\u64AD\u8B58\u5225\u78BC" };
      return withReplayIds(opts.seed, () => this.applyBatch(cmds, opts));
    }
    return this.applyBatch(cmds, opts);
  }
  applyBatch(cmds, opts) {
    const snapshot = deepClone(this.doc);
    const working = deepClone(this.doc);
    const provenance = opts.provenance ?? "user_specified";
    const createdIds = [];
    const affectedIds = [];
    const warnings = [];
    let pendingTarget = null;
    let pendingStepCmds = [];
    const flushPendingStepEdits = () => {
      if (pendingStepCmds.length === 0 || !pendingTarget) return true;
      const persisted = persistCanvasEditsToTarget(working, pendingTarget, pendingStepCmds);
      pendingStepCmds = [];
      pendingTarget = null;
      return persisted;
    };
    for (let i = 0; i < cmds.length; i++) {
      const cmd = cmds[i];
      const isFlowCmd = cmd.type.startsWith("flow.");
      if (isFlowCmd) {
        if (!flushPendingStepEdits()) {
          return { ok: false, code: "INVALID_COMMAND", reason: "\u7121\u6CD5\u5C07\u524D\u6BB5\u756B\u5E03\u4FEE\u6539\u4FDD\u5B58\u81F3\u539F\u88FD\u7A0B\u7AD9\u9EDE\uFF0C\u6574\u6279\u547D\u4EE4\u5DF2\u5B89\u5168\u56DE\u6EFE", commandIndex: i };
        }
      }
      const liveGuard = isFlowCmd ? { trackForStep: false, target: null } : checkLiveFlowEditGuard(working, cmd);
      if (liveGuard.error) return { ...liveGuard.error, commandIndex: i };
      const preNodeIds = liveGuard.trackForStep && liveGuard.target && isMultiIdGeneratorCommand(cmd) ? new Set(getActiveArtboard(working, liveGuard.target.baseAbId).nodeIds) : null;
      const res = applySingleCommand(working, cmd, provenance);
      if (!res.ok) return { ...res, commandIndex: i };
      if (res.createdIds?.some((id) => Object.hasOwn(snapshot.nodes, id) || createdIds.includes(id))) {
        return { ok: false, code: "DUPLICATE_ID", reason: "\u91CD\u64AD\u8B58\u5225\u78BC\u91CD\u8907\uFF0C\u8ACB\u91CD\u65B0\u7522\u751F\u5019\u9078", commandIndex: i };
      }
      if (res.createdIds) createdIds.push(...res.createdIds);
      if (res.affectedIds) affectedIds.push(...res.affectedIds);
      if (res.warnings) warnings.push(...res.warnings);
      if (isFlowCmd && working.processFlow) {
        projectFlowActiveStepOnDoc(working, replayMiniDocWithBus);
      } else if (liveGuard.trackForStep && liveGuard.target) {
        pendingTarget = liveGuard.target;
        recordExecutedStepCommand(cmd, res.createdIds, preNodeIds, working, liveGuard.target.baseAbId, pendingStepCmds);
      }
    }
    if (!flushPendingStepEdits()) {
      return { ok: false, code: "INVALID_COMMAND", reason: "\u7121\u6CD5\u5C07\u756B\u5E03\u4FEE\u6539\u4FDD\u5B58\u81F3\u76EE\u6A19\u88FD\u7A0B\u7AD9\u9EDE\uFF0C\u6574\u6279\u547D\u4EE4\u5DF2\u5B89\u5168\u56DE\u6EFE" };
    }
    if (provenance === "ai_candidate") {
      const error = validateAiResult(working);
      if (error) return error;
    }
    if (!opts.skipHistory) this.recordUndo(snapshot);
    this.doc = working;
    this.doc.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.dirtyFlag = true;
    return { ok: true, createdIds, affectedIds, warnings: warnings.length ? warnings : void 0 };
  }
  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    const redoEntry = deepClone(this.doc);
    if (redoEntry.artboards.some((a) => a.id === prev.activeArtboardId)) {
      redoEntry.activeArtboardId = prev.activeArtboardId;
    }
    this.redoStack.push(redoEntry);
    this.doc = prev;
    this.dirtyFlag = true;
    return true;
  }
  redo() {
    const next = this.redoStack.pop();
    if (!next) return false;
    const undoEntry = deepClone(this.doc);
    if (undoEntry.artboards.some((a) => a.id === next.activeArtboardId)) {
      undoEntry.activeArtboardId = next.activeArtboardId;
    }
    this.undoStack.push(undoEntry);
    this.doc = next;
    this.dirtyFlag = true;
    return true;
  }
};

// src/features/profile/commands/ai.ts
function requireInput(ok, message) {
  if (!ok) throw new Error(message);
}
function pixels(value, unit, ab) {
  if (unit === "px") return value;
  requireInput(unit === "nm" || unit === "um", "\u8ACB\u6307\u5B9A px\u3001nm \u6216 um");
  const scale = ab.calibration?.pxPerUm;
  requireInput(ab.scaleMode === "calibrated" && scale && scale > 0, "\u8ACB\u5148\u6821\u6B63\u756B\u677F\u6216\u63D0\u4F9B px \u793A\u610F\u5C3A\u5BF8");
  return convertUnitValue(value, unit, "um") * scale;
}
function draft(ab, width, depth, unit) {
  requireInput(typeof width === "number" && Number.isFinite(width) && width > 0, "\u8ACB\u88DC\u5145\u6E9D\u69FD\u5BEC\u5EA6");
  requireInput(typeof depth === "number" && Number.isFinite(depth) && depth > 0, "\u8ACB\u88DC\u5145\u6E9D\u69FD\u6DF1\u5EA6");
  requireInput(unit === "px" || unit === "nm" || unit === "um", "\u8ACB\u88DC\u5145\u5BEC\u3001\u6DF1\u7684\u5171\u540C\u55AE\u4F4D px\u3001nm \u6216 um");
  const fit = Math.min(ab.width * 0.6 / width, ab.height * 0.6 / depth);
  const schematic = unit !== "px" && ab.scaleMode !== "calibrated";
  const w = schematic ? width * fit : pixels(width, unit, ab);
  const h = schematic ? depth * fit : pixels(depth, unit, ab);
  const id = nextUid("tr");
  const cmds = [{
    type: "node.add",
    artboardId: ab.id,
    node: {
      id,
      type: "trench",
      name: "AI \u6E9D\u69FD\u521D\u7A3F",
      x: (ab.width - w) / 2,
      y: (ab.height - h) / 2,
      visible: true,
      locked: false,
      w,
      h,
      taper: 0,
      radius: 0,
      oxideThick: 0,
      bottomEtch: false,
      splitPoly: false,
      oxideMat: "oxide",
      fillMat: "poly_n",
      lowerFillMat: "poly_p",
      fillHeightRatio: 1
    }
  }];
  if (unit !== "px") {
    cmds.push(
      { type: "spec.set", nodeId: id, paramKey: "width", spec: { nominal: width, unit } },
      { type: "spec.set", nodeId: id, paramKey: "depth", spec: { nominal: depth, unit } }
    );
  }
  return cmds;
}
function computeValue(node, field, value, mode, unit, ab) {
  const before = Reflect.get(node, field);
  requireInput(Object.hasOwn(node, field) && typeof before === typeof value, "\u9078\u53D6\u7269\u4EF6\u6C92\u6709\u6B64\u53C3\u6578\u6216\u578B\u5225\u4E0D\u7B26");
  if (typeof value !== "number") {
    requireInput(mode === "set" && unit === void 0, "\u6587\u5B57\u3001\u6750\u6599\u8207\u958B\u95DC\u53EA\u80FD\u76F4\u63A5\u6307\u5B9A");
    if (["mat", "fillMat", "lowerFillMat", "oxideMat"].includes(field)) {
      requireInput(typeof value === "string" && Object.hasOwn(MATERIALS, value), "\u8ACB\u6307\u5B9A\u6750\u6599\u5EAB\u4E2D\u7684\u6750\u6599\u4EE3\u78BC");
    }
    return value;
  }
  requireInput(typeof before === "number" && Number.isFinite(value), "\u8ACB\u63D0\u4F9B\u6709\u9650\u6578\u503C");
  if (mode === "percent") {
    requireInput(unit === void 0, "\u767E\u5206\u6BD4\u4E0D\u53EF\u6DF7\u7528\u9577\u5EA6\u55AE\u4F4D");
    return before * (100 + value) / 100;
  }
  const scalar = field === "fillHeightRatio" || field === "angleDeg";
  requireInput(!scalar || unit === void 0, "\u6B64\u6B04\u4F4D\u4E0D\u63A5\u53D7\u9577\u5EA6\u55AE\u4F4D");
  const n = scalar ? value : pixels(value, unit, ab);
  return mode === "add" ? before + n : n;
}
function compileAi(doc, artboardId, selection, operations, module, onBlocked) {
  const ab = doc.artboards.find((a) => a.id === artboardId);
  requireInput(ab && doc.activeArtboardId === ab.id, "\u8ACB\u5207\u56DE\u6307\u5B9A\u756B\u677F\u518D\u63D0\u51FA\u8981\u6C42");
  requireInput(Array.isArray(selection) && selection.every((id) => ab.nodeIds.includes(id) && Object.hasOwn(doc.nodes, id)), "\u9078\u53D6\u7BC4\u570D\u5DF2\u5931\u6548");
  requireInput(Array.isArray(operations) && operations.length > 0 && operations.length <= 100, "\u8ACB\u63D0\u4F9B 1 \u81F3 100 \u9805\u64CD\u4F5C");
  const groups = [];
  const blocked = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  for (const op of operations) {
    requireInput(op && typeof op === "object" && !Array.isArray(op), "\u64CD\u4F5C\u683C\u5F0F\u932F\u8AA4");
    const { id, field, value, mode = "set", unit, dependsOn = [] } = op;
    requireInput(typeof id === "string" && typeof field === "string" && ["set", "add", "percent"].includes(mode), "\u64CD\u4F5C\u683C\u5F0F\u932F\u8AA4");
    const keys = ["id", "field", "value", "mode", "unit", "dependsOn"];
    if (id === "@new" && field === "trench") keys.push("width");
    requireInput(Object.keys(op).every((k) => keys.includes(k)), "\u62D2\u7D55\u672A\u6388\u6B0A\u7684\u547D\u4EE4\u6B04\u4F4D");
    requireInput(Array.isArray(dependsOn) && dependsOn.length <= groups.length && dependsOn.every((d) => groups.some((g) => g.id === d)), "\u4F9D\u8CF4\u5FC5\u9808\u6307\u5411\u5DF2\u5217\u51FA\u7684\u7FA4\u7D44");
    const key = JSON.stringify([id, field]);
    requireInput(!seen.has(key), "\u540C\u4E00\u6B04\u4F4D\u6709\u591A\u500B\u5EFA\u8B70\uFF0C\u8ACB\u5408\u4F75\u70BA\u4E00\u6B21\u8B8A\u66F4");
    seen.add(key);
    let label;
    let commands;
    if (id === "@new") {
      requireInput(!selection.length && mode === "set", "\u8ACB\u6E05\u9664\u9078\u53D6\u5F8C\u518D\u65B0\u589E\u521D\u7A3F");
      if (field === "module") {
        requireInput(module && module.type === "module.insert" && module.moduleId === value && !unit, "\u8ACB\u5148\u9078\u53D6\u5DF2\u6388\u6B0A\u7684\u6A21\u7D44\u7248\u672C");
        label = `\u63D2\u5165 ${module.moduleName} v${module.versionNum}`;
        commands = [{ ...module, artboardId, mode: "pinned" }];
      } else {
        requireInput(field === "trench", "\u8ACB\u6307\u5B9A\u6E9D\u69FD\u6216\u6A21\u7D44");
        commands = draft(ab, op.width, value, unit);
        label = `\u65B0\u589E\u6E9D\u69FD \u5BEC ${op.width} \xD7 \u6DF1 ${value} ${unit}\uFF08\u9810\u8A2D\u591A\u6676\u77FD\u3001\u7121\u6C27\u5316\u5C64\uFF09`;
      }
    } else if (id === "@board") {
      requireInput(!selection.length && mode === "set" && !unit && ["fontSize", "strokeWidth", "showLegend"].includes(field), "\u8ACB\u6E05\u9664\u9078\u53D6\u4E26\u6307\u5B9A\u55AE\u4E00\u756B\u677F\u7684\u51FA\u7248\u5448\u73FE");
      commands = [{ type: "artboard.sync_style", sourceArtboardId: ab.id, targetArtboardIds: [ab.id], styleOverrides: { [field]: value } }];
      label = `${ab.name} \xB7 ${field} ${Reflect.get(ab.styleOverrides ?? {}, field) ?? "\u9810\u8A2D"} \u2192 ${value}`;
    } else {
      requireInput(selection.includes(id), "\u64CD\u4F5C\u8D85\u51FA\u672C\u6B21\u9078\u53D6\u7BC4\u570D\uFF0C\u8ACB\u91CD\u65B0\u9078\u53D6");
      const node = doc.nodes[id];
      let next;
      try {
        next = computeValue(node, field, value, mode, unit, ab);
      } catch (error) {
        if (!onBlocked || !(error instanceof Error)) throw error;
        blocked.set("g" + (groups.length + 1), `${node.name} \xB7 ${field}\uFF1A${error.message}`);
      }
      commands = [{ type: "node.update", id, patch: { [field]: next } }];
      label = `${node.name} (${id}) \xB7 ${field} ${Reflect.get(node, field)} \u2192 ${next}${node.moduleRef ? "\uFF08\u672C\u8655\u8986\u5BEB\uFF09" : ""}`;
    }
    groups.push({ id: "g" + (groups.length + 1), label, commands, dependsOn });
  }
  const bus = new ProfileCommandBus(doc);
  for (; ; ) {
    const active = groups.filter((g) => {
      if (g.dependsOn.some((id) => blocked.has(id))) blocked.set(g.id, g.label + " \u7F3A\u5C11\u524D\u7F6E\u9805");
      return !blocked.has(g.id);
    });
    requireInput(active.length, [...blocked.values()].join("\uFF1B"));
    const commands = active.flatMap((g) => g.commands);
    const result = bus.dispatchBatch(commands, { provenance: "ai_candidate" });
    if (result.ok) {
      if (blocked.size) onBlocked?.([...blocked.values()].join("\uFF1B"));
      return active;
    }
    const failed = result.commandIndex === void 0 ? void 0 : commands[result.commandIndex];
    const group = failed && active.find((g) => g.commands.includes(failed));
    requireInput(onBlocked && group, result.reason);
    blocked.set(group.id, group.label + "\uFF1A" + result.reason);
  }
}

// src/features/profile/process/replayAdapter.ts
var busCommandReplay = (baseDoc, _artboardId, commands) => {
  const bus = new ProfileCommandBus(baseDoc);
  const res = bus.dispatchBatch(commands, { skipHistory: true });
  if (!res.ok) return { ok: false, reason: res.reason };
  return { ok: true, doc: bus.getDocument() };
};
function resolveFlowWithBus(doc, sectionId, variantId) {
  return resolveProcessTimeline(doc, busCommandReplay, sectionId, variantId);
}

// src/features/profile/comparison/engineeringDiff.ts
function cleanFloat3(n) {
  if (Math.abs(n) < 1e-12) return 0;
  return Number(n.toPrecision(12));
}
function unitGlyph3(u) {
  return u === "um" ? "\u03BCm" : u === "A" ? "\xC5" : u === "deg" ? "\xB0" : u === "ratio" ? "" : u;
}
function formatDeltaNumber(delta, unit) {
  const clean = cleanFloat3(delta);
  const sign = clean > 0 ? "+" : "";
  return `${sign}${formatPreciseNumber(clean)}${unitGlyph3(unit) ? " " + unitGlyph3(unit) : ""}`;
}
function formatPercentDelta(baseline, compare) {
  if (Math.abs(baseline) < 1e-12) {
    return { percent: void 0, display: "\u2014 (\u96F6\u57FA\u6E96)" };
  }
  const pct = cleanFloat3((compare - baseline) / baseline * 100);
  const sign = pct > 0 ? "+" : "";
  return { percent: pct, display: `${sign}${pct.toFixed(2)}%` };
}
function normalizeEngineeringPair(base, cmp) {
  const bVal = base?.value;
  const cVal = cmp?.value;
  if (bVal === void 0 || cVal === void 0 || !Number.isFinite(bVal) || !Number.isFinite(cVal)) return null;
  const bUnit = base?.unit ?? "nm";
  const cUnit = cmp?.unit ?? bUnit;
  if (!areUnitsCompatible(bUnit, cUnit)) return null;
  const baseValue = bUnit === cUnit ? cleanFloat3(bVal) : cleanFloat3(convertUnitValue(bVal, bUnit, cUnit));
  const compareValue = cleanFloat3(cVal);
  return { baseValue, compareValue, delta: cleanFloat3(compareValue - baseValue), unit: cUnit };
}
function approxEqValue(a, b, unitA = "nm", unitB = "nm") {
  if (a === void 0 && b === void 0) return true;
  if (a === void 0 || b === void 0 || !Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (!areUnitsCompatible(unitA, unitB)) return false;
  const bInA = unitA === unitB ? b : cleanFloat3(convertUnitValue(b, unitB, unitA));
  return Math.abs(a - bInA) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(bInA));
}
function normalizedLimitsEquivalent(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const unitA = a.unit ?? "nm";
  const unitB = b.unit ?? unitA;
  if (!areUnitsCompatible(unitA, unitB)) return false;
  return approxEqValue(a.min, b.min, unitA, unitB) && approxEqValue(a.max, b.max, unitA, unitB) && approxEqValue(a.nominal, b.nominal, unitA, unitB);
}
function classifySpecChange(opts) {
  if (opts.valueChanged) return "engineering_value";
  if (!opts.limitsEquivalent) return "spec_limits";
  if (opts.versionOrSourceChanged) return "version_only";
  if (opts.unitExpressionChanged) return "unit_expression_only";
  return "none";
}
function approxEq(a, b) {
  if (a === void 0 && b === void 0) return true;
  if (a === void 0 || b === void 0) return false;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}
function getNodeMaterialSummary(n) {
  if (n.type === "layer" || n.type === "path" || n.type === "implant") return n.mat;
  if (n.type === "trench" || n.type === "branch") return `${n.fillMat}/${n.oxideMat}`;
  return "";
}
function compareNodeDetails(a, b) {
  const geometryChanges = [];
  const engineeringChanges = [];
  const styleOnlyChanges = [];
  let materialChange;
  if (a.type !== b.type) {
    geometryChanges.push(`\u985E\u578B\u8B8A\u66F4 ${a.type} \u2192 ${b.type}`);
  } else {
    const matA = getNodeMaterialSummary(a);
    const matB = getNodeMaterialSummary(b);
    if (matA !== matB) {
      materialChange = { from: matA, to: matB };
    }
    if (a.type === "layer" && b.type === "layer") {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y)) geometryChanges.push(`\u4F4D\u7F6E (${a.x},${a.y}) \u2192 (${b.x},${b.y})`);
      if (!approxEq(a.w, b.w)) geometryChanges.push(`\u5BEC\u5EA6 ${a.w} \u2192 ${b.w} px`);
      if (!approxEq(a.h, b.h)) geometryChanges.push(`\u9AD8\u5EA6 ${a.h} \u2192 ${b.h} px`);
    } else if (a.type === "trench" && b.type === "trench") {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y)) geometryChanges.push(`\u4F4D\u7F6E (${a.x},${a.y}) \u2192 (${b.x},${b.y})`);
      if (!approxEq(a.w, b.w)) geometryChanges.push(`\u69FD\u5BEC ${a.w} \u2192 ${b.w} px`);
      if (!approxEq(a.h, b.h)) geometryChanges.push(`\u69FD\u6DF1 ${a.h} \u2192 ${b.h} px`);
      if (!approxEq(a.taper, b.taper)) geometryChanges.push(`\u659C\u58C1 ${a.taper} \u2192 ${b.taper} px`);
      if (!approxEq(a.radius, b.radius)) geometryChanges.push(`\u5713\u89D2 ${a.radius} \u2192 ${b.radius} px`);
      if (!approxEq(a.oxideThick, b.oxideThick)) geometryChanges.push(`\u6C27\u5316\u819C\u539A ${a.oxideThick} \u2192 ${b.oxideThick} px`);
    } else if (a.type === "branch" && b.type === "branch") {
      if (!approxEq(a.angleDeg, b.angleDeg)) geometryChanges.push(`\u89D2\u5EA6 ${a.angleDeg}\xB0 \u2192 ${b.angleDeg}\xB0`);
      if (!approxEq(a.length, b.length)) geometryChanges.push(`\u9577\u5EA6 ${a.length} \u2192 ${b.length} px`);
      if (!approxEq(a.entryW, b.entryW) || !approxEq(a.tipW, b.tipW)) geometryChanges.push(`\u5BEC\u5EA6 ${a.entryW}/${a.tipW} \u2192 ${b.entryW}/${b.tipW} px`);
      if (!approxEq(a.oxideThick, b.oxideThick)) geometryChanges.push(`\u6C27\u5316\u819C\u539A ${a.oxideThick} \u2192 ${b.oxideThick} px`);
    } else if (a.type === "implant" && b.type === "implant") {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y) || !approxEq(a.w, b.w) || !approxEq(a.h, b.h)) {
        geometryChanges.push(`\u647B\u96DC\u5340 (${a.w}\xD7${a.h}) \u2192 (${b.w}\xD7${b.h}) px`);
      }
    } else if (a.type === "path" && b.type === "path") {
      if (JSON.stringify(a.anchors) !== JSON.stringify(b.anchors)) geometryChanges.push("\u81EA\u7531\u8DEF\u5F91\u7BC0\u9EDE\u5E7E\u4F55\u8B8A\u66F4");
    } else if (a.type === "dimension" && b.type === "dimension") {
      if (!approxEq(a.x1, b.x1) || !approxEq(a.y1, b.y1) || !approxEq(a.x2, b.x2) || !approxEq(a.y2, b.y2)) {
        geometryChanges.push("\u6A19\u8A3B\u7AEF\u9EDE\u8B8A\u66F4");
      }
      if (!approxEq(a.labelX, b.labelX) || !approxEq(a.labelY, b.labelY)) {
        styleOnlyChanges.push("\u6A19\u8A3B\u6587\u5B57\u4F4D\u7F6E\u8ABF\u6574");
      }
      if (a.label !== b.label && geometryChanges.length === 0) {
        styleOnlyChanges.push(`\u6A19\u8A3B\u6587\u5B57\u300C${a.label}\u300D\u2192\u300C${b.label}\u300D`);
      }
    }
    const specKeys = /* @__PURE__ */ new Set([...Object.keys(a.specs ?? {}), ...Object.keys(b.specs ?? {})]);
    for (const key of specKeys) {
      const sa = a.specs?.[key];
      const sb = b.specs?.[key];
      if (!sa && sb) {
        engineeringChanges.push(`\u65B0\u589E\u898F\u683C ${key}`);
      } else if (sa && !sb) {
        engineeringChanges.push(`\u79FB\u9664\u898F\u683C ${key}`);
      } else if (sa && sb) {
        const valChanged = !approxEq(sa.designValue, sb.designValue) || sa.unit !== sb.unit;
        const limChanged = !approxEq(sa.min, sb.min) || !approxEq(sa.max, sb.max) || !approxEq(sa.nominal, sb.nominal);
        if (valChanged) {
          engineeringChanges.push(`${key} \u8A2D\u8A08\u503C ${sa.designValue ?? "\u2014"} ${sa.unit} \u2192 ${sb.designValue ?? "\u2014"} ${sb.unit}`);
        }
        if (limChanged) {
          engineeringChanges.push(`${key} \u898F\u683C\u754C\u9650\u8B8A\u66F4`);
        }
      }
    }
    if ("label" in a && "label" in b && a.type !== "dimension" && a.label !== b.label) {
      styleOnlyChanges.push(`\u986F\u793A\u5716\u8AAA\u300C${a.label}\u300D\u2192\u300C${b.label}\u300D`);
    }
    if (a.name !== b.name && geometryChanges.length === 0 && !materialChange && engineeringChanges.length === 0) {
      styleOnlyChanges.push(`\u540D\u7A31\u300C${a.name}\u300D\u2192\u300C${b.name}\u300D`);
    }
    if (a.visible !== b.visible) {
      styleOnlyChanges.push(b.visible ? "\u986F\u793A\u5207\u63DB\uFF1A\u96B1\u85CF \u2192 \u986F\u793A" : "\u986F\u793A\u5207\u63DB\uFF1A\u986F\u793A \u2192 \u96B1\u85CF");
    }
  }
  let status = "unchanged";
  if (geometryChanges.length > 0) status = "geometry_changed";
  else if (materialChange) status = "material_changed";
  else if (engineeringChanges.length > 0) status = "engineering_changed";
  else if (styleOnlyChanges.length > 0) status = "style_only";
  return { status, geometryChanges, materialChange, engineeringChanges, styleOnlyChanges };
}
function diffSnapshots2(baselineSnap, compareSnap) {
  const entries = [];
  const seen = /* @__PURE__ */ new Set();
  const allIds = [.../* @__PURE__ */ new Set([...baselineSnap.nodeIds, ...compareSnap.nodeIds])];
  for (const id of allIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const a = baselineSnap.nodes[id];
    const b = compareSnap.nodes[id];
    if (!a && !b) continue;
    if (!a && b) {
      entries.push({
        nodeId: id,
        nodeName: b.name,
        nodeType: b.type,
        status: "added",
        isStructuralChange: b.type !== "dimension" && b.type !== "callout",
        compareNode: b,
        geometryChanges: ["\u65B0\u589E\u7D50\u69CB"],
        engineeringChanges: [],
        styleOnlyChanges: [],
        bounds: getNodeBounds(b) ?? void 0
      });
      continue;
    }
    if (a && !b) {
      entries.push({
        nodeId: id,
        nodeName: a.name,
        nodeType: a.type,
        status: "removed",
        isStructuralChange: a.type !== "dimension" && a.type !== "callout",
        baselineNode: a,
        geometryChanges: ["\u79FB\u9664\u7D50\u69CB"],
        engineeringChanges: [],
        styleOnlyChanges: [],
        bounds: getNodeBounds(a) ?? void 0
      });
      continue;
    }
    const cmp = compareNodeDetails(a, b);
    entries.push({
      nodeId: id,
      nodeName: b.name || a.name,
      nodeType: b.type,
      status: cmp.status,
      isStructuralChange: cmp.status === "geometry_changed" || cmp.status === "material_changed" || cmp.status === "engineering_changed",
      baselineNode: a,
      compareNode: b,
      geometryChanges: cmp.geometryChanges,
      materialChange: cmp.materialChange,
      engineeringChanges: cmp.engineeringChanges,
      styleOnlyChanges: cmp.styleOnlyChanges,
      bounds: getNodeBounds(b) ?? getNodeBounds(a) ?? void 0
    });
  }
  return entries;
}
var PARAM_LABELS = {
  thickness: "\u539A\u5EA6",
  depth: "\u6DF1\u5EA6",
  width: "\u5BEC\u5EA6",
  spacing: "\u9593\u8DDD",
  pitch: "\u7BC0\u8DDD",
  angle: "\u89D2\u5EA6",
  fillet: "\u5713\u89D2",
  filmThickness: "\u6C27\u5316\u819C\u539A"
};
function computeEngineeringDiffsFromSnapshots(baselineSnap, compareSnap, opts) {
  const items = [];
  const allIds = [.../* @__PURE__ */ new Set([...baselineSnap.nodeIds, ...compareSnap.nodeIds])];
  const isAnisotropic = Boolean(
    opts.baselineAb?.styleOverrides?.nonUniformHint || opts.compareAb?.styleOverrides?.nonUniformHint
  );
  const isUncalibrated = Boolean(
    opts.baselineAb?.scaleMode === "schematic" && opts.compareAb?.scaleMode === "schematic"
  );
  for (const nodeId of allIds) {
    const a = baselineSnap.nodes[nodeId];
    const b = compareSnap.nodes[nodeId];
    const nodeName = b?.name ?? a?.name ?? nodeId;
    const specKeys = /* @__PURE__ */ new Set([...Object.keys(a?.specs ?? {}), ...Object.keys(b?.specs ?? {})]);
    for (const paramKey of specKeys) {
      const sa = a?.specs?.[paramKey];
      const sb = b?.specs?.[paramKey];
      const unit = sb?.unit ?? sa?.unit ?? "nm";
      const featureLabel = `${nodeName} \xB7 ${PARAM_LABELS[paramKey] ?? paramKey}`;
      const id = `${opts.stepId ?? "final"}:${nodeId}:${paramKey}`;
      const baseMeas = sa?.measurements?.[sa.measurements.length - 1] ?? sa?.measurement;
      const cmpMeas = sb?.measurements?.[sb.measurements.length - 1] ?? sb?.measurement;
      const baselineRange = sa ? { min: sa.min, nominal: sa.nominal, max: sa.max, specVersion: sa.version ?? sa.sourceRef } : void 0;
      const compareRange = sb ? { min: sb.min, nominal: sb.nominal, max: sb.max, specVersion: sb.version ?? sb.sourceRef } : void 0;
      const limitsEquivalent = normalizedLimitsEquivalent(
        sa ? { min: sa.min, nominal: sa.nominal, max: sa.max, unit: sa.unit } : void 0,
        sb ? { min: sb.min, nominal: sb.nominal, max: sb.max, unit: sb.unit } : void 0
      );
      const versionOrSourceChanged = Boolean(
        sa && sb && (sa.version ?? sa.sourceRef ?? "") !== (sb.version ?? sb.sourceRef ?? "")
      );
      const unitExpressionChanged = Boolean(sa && sb && sa.unit !== sb.unit);
      const specVersionChanged = Boolean(sa && sb && (!limitsEquivalent || versionOrSourceChanged));
      if (!opts.sectionMatched) {
        items.push({
          id,
          stepId: opts.stepId,
          stepCode: opts.stepCode,
          sectionId: opts.sectionId,
          nodeId,
          nodeName,
          paramKey,
          featureLabel,
          sourceKind: "design_spec",
          unit,
          baselineDisplay: sa?.designValue !== void 0 ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph3(sa.unit)}` : "\u2014",
          compareDisplay: sb?.designValue !== void 0 ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph3(sb.unit)}` : "\u2014",
          deltaDisplay: "\u7121\u6CD5\u5B9A\u91CF\u6BD4\u8F03\uFF08\u5207\u9762\u4E0D\u5C0D\u61C9\uFF09",
          baselineRange,
          compareRange,
          specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: "unmatched_section",
          reliabilityNote: "\u5169\u5074\u5207\u9762\u7121\u6CD5\u5C0D\u61C9\uFF0C\u4E0D\u53EF\u63A8\u7B97\u5B9A\u91CF\u5DEE\u984D",
          changed: true
        });
        continue;
      }
      if (sa?.location && sb?.location && sa.location !== sb.location) {
        items.push({
          id,
          stepId: opts.stepId,
          stepCode: opts.stepCode,
          sectionId: opts.sectionId,
          nodeId,
          nodeName,
          paramKey,
          featureLabel,
          sourceKind: "design_spec",
          unit,
          baselineDisplay: sa.designValue !== void 0 ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph3(sa.unit)} (${sa.location})` : "\u2014",
          compareDisplay: sb.designValue !== void 0 ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph3(sb.unit)} (${sb.location})` : "\u2014",
          deltaDisplay: "\u7121\u6CD5\u5B9A\u91CF\u6BD4\u8F03\uFF08\u5DE5\u7A0B\u4F4D\u7F6E\u4E0D\u540C\uFF09",
          baselineRange,
          compareRange,
          specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: "different_location",
          reliabilityNote: `\u5DE5\u7A0B\u4F4D\u7F6E\u4E0D\u7B26\uFF08${sa.location} vs ${sb.location}\uFF09\uFF0C\u4E0D\u53EF\u76F4\u63A5\u76F8\u6E1B`,
          changed: true
        });
        continue;
      }
      if (sa && sb && !areUnitsCompatible(sa.unit, sb.unit)) {
        items.push({
          id,
          stepId: opts.stepId,
          stepCode: opts.stepCode,
          sectionId: opts.sectionId,
          nodeId,
          nodeName,
          paramKey,
          featureLabel,
          sourceKind: "design_spec",
          unit,
          baselineDisplay: sa.designValue !== void 0 ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph3(sa.unit)}` : "\u2014",
          compareDisplay: sb.designValue !== void 0 ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph3(sb.unit)}` : "\u2014",
          deltaDisplay: "\u55AE\u4F4D\u91CF\u7DB1\u4E0D\u7B26",
          baselineRange,
          compareRange,
          specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: "unit_mismatch",
          reliabilityNote: `\u55AE\u4F4D ${sa.unit} \u8207 ${sb.unit} \u91CF\u7DB1\u4E0D\u76F8\u5BB9`,
          changed: true
        });
        continue;
      }
      const pair = normalizeEngineeringPair(
        sa ? { value: sa.designValue, unit: sa.unit } : void 0,
        sb ? { value: sb.designValue, unit: sb.unit } : void 0
      );
      if (!pair) {
        const reliability = isAnisotropic ? "anisotropic" : isUncalibrated ? "uncalibrated" : "insufficient_data";
        const rawBase = sa?.designValue;
        const rawCmp2 = sb?.designValue;
        items.push({
          id,
          stepId: opts.stepId,
          stepCode: opts.stepCode,
          sectionId: opts.sectionId,
          nodeId,
          nodeName,
          paramKey,
          featureLabel,
          sourceKind: "design_spec",
          unit,
          baselineValue: rawBase,
          compareValue: rawCmp2,
          baselineDisplay: rawBase !== void 0 ? `${formatPreciseNumber(rawBase)} ${unitGlyph3(sa.unit)}` : "\u672A\u586B\u8A2D\u8A08\u503C",
          compareDisplay: rawCmp2 !== void 0 ? `${formatPreciseNumber(rawCmp2)} ${unitGlyph3(sb.unit)}` : "\u672A\u586B\u8A2D\u8A08\u503C",
          deltaDisplay: "\u8CC7\u6599\u4E0D\u8DB3\uFF08\u7121\u5B8C\u6574\u8A2D\u8A08\u503C\uFF09",
          baselineRange,
          compareRange,
          specVersionChanged,
          specChangeKind: classifySpecChange({
            limitsEquivalent,
            versionOrSourceChanged,
            unitExpressionChanged
          }),
          measurementBaseline: baseMeas ? { value: baseMeas.value, unit: baseMeas.unit, source: baseMeas.source } : void 0,
          measurementCompare: cmpMeas ? { value: cmpMeas.value, unit: cmpMeas.unit, source: cmpMeas.source } : void 0,
          reliability,
          reliabilityNote: isAnisotropic ? "\u975E\u7B49\u6BD4\u4F8B\u5716\u9762\u4E14\u7F3A\u5C11\u660E\u78BA\u5DE5\u7A0B\u8A2D\u8A08\u503C\uFF0C\u4E0D\u63A8\u7B97\u5B9A\u91CF\u5DEE\u984D" : isUncalibrated ? "\u672A\u6821\u6B63\u793A\u610F\u5716\u4E14\u7F3A\u5C11\u660E\u78BA\u5DE5\u7A0B\u8A2D\u8A08\u503C\uFF0C\u4E0D\u63A8\u7B97\u5B9A\u91CF\u5DEE\u984D" : "\u81F3\u5C11\u4E00\u5074\u7F3A\u5C11\u660E\u78BA\u8A2D\u8A08\u503C",
          changed: rawBase !== rawCmp2 || specVersionChanged
        });
        continue;
      }
      const { baseValue: baseInCmpUnit, compareValue: rawCmp, delta } = pair;
      const pct = formatPercentDelta(baseInCmpUnit, rawCmp);
      const valueChanged = Math.abs(delta) > 1e-9 * Math.max(1, Math.abs(baseInCmpUnit), Math.abs(rawCmp));
      const changed = valueChanged || specVersionChanged;
      const specChangeKind = classifySpecChange({
        valueChanged,
        limitsEquivalent,
        versionOrSourceChanged,
        unitExpressionChanged
      });
      items.push({
        id,
        stepId: opts.stepId,
        stepCode: opts.stepCode,
        sectionId: opts.sectionId,
        nodeId,
        nodeName,
        paramKey,
        featureLabel,
        sourceKind: "design_spec",
        unit: sb.unit,
        baselineValue: baseInCmpUnit,
        compareValue: rawCmp,
        baselineDisplay: `${formatPreciseNumber(pair.baseValue)} ${unitGlyph3(sa.unit)}`.trim(),
        compareDisplay: `${formatPreciseNumber(rawCmp)} ${unitGlyph3(sb.unit)}`.trim(),
        delta,
        deltaDisplay: formatDeltaNumber(delta, sb.unit),
        percentDelta: pct.percent,
        percentDisplay: pct.display,
        baselineRange,
        compareRange,
        specVersionChanged,
        specChangeKind,
        measurementBaseline: baseMeas ? { value: baseMeas.value, unit: baseMeas.unit, source: baseMeas.source } : void 0,
        measurementCompare: cmpMeas ? { value: cmpMeas.value, unit: cmpMeas.unit, source: cmpMeas.source } : void 0,
        reliability: "quantitative",
        changed
      });
    }
  }
  return items;
}

// src/features/profile/comparison/rulePairing.ts
function formatLimits(r) {
  if (!r) return "\u7121\u898F\u5247";
  const u = unitGlyph3(r.unit);
  const parts = [];
  if (r.min !== void 0) parts.push(`\u2265 ${formatPreciseNumber(r.min)} ${u}`);
  if (r.max !== void 0) parts.push(`\u2264 ${formatPreciseNumber(r.max)} ${u}`);
  if (r.nominal !== void 0 && parts.length === 0) parts.push(`Nom ${formatPreciseNumber(r.nominal)} ${u}`);
  return parts.length ? parts.join(" / ") : "\u7121\u4E0A\u4E0B\u9650";
}
function ruleVersion(r) {
  return r?.version ?? r?.sourceRef;
}
function ruleSignature(r) {
  return JSON.stringify({
    sourceRef: r.sourceRef,
    name: r.name,
    scope: r.scope,
    stepId: r.stepId,
    sectionId: r.sectionId,
    exprKind: r.exprKind,
    terms: r.terms
  });
}
function pairDesignRules(baseRules, cmpRules) {
  const pairs = [];
  const usedBase = /* @__PURE__ */ new Set();
  const usedCmp = /* @__PURE__ */ new Set();
  const cmpById = new Map(cmpRules.map((r) => [r.id, r]));
  for (const b of baseRules) {
    const c = cmpById.get(b.id);
    if (c && !usedCmp.has(c.id)) {
      pairs.push({ key: b.id, base: b, cmp: c, status: "matched" });
      usedBase.add(b.id);
      usedCmp.add(c.id);
    }
  }
  const cmpBySignature = /* @__PURE__ */ new Map();
  for (const c of cmpRules) {
    if (usedCmp.has(c.id) || !c.sourceRef?.trim()) continue;
    const sig = ruleSignature(c);
    const arr = cmpBySignature.get(sig) ?? [];
    arr.push(c);
    cmpBySignature.set(sig, arr);
  }
  for (const b of baseRules) {
    if (usedBase.has(b.id) || !b.sourceRef?.trim()) continue;
    const cands = (cmpBySignature.get(ruleSignature(b)) ?? []).filter((c) => !usedCmp.has(c.id));
    if (cands.length === 1) {
      const c = cands[0];
      pairs.push({ key: `${b.id}~${c.id}`, base: b, cmp: c, status: "matched" });
      usedBase.add(b.id);
      usedCmp.add(c.id);
    }
  }
  const restBase = baseRules.filter((r) => !usedBase.has(r.id));
  const restCmp = cmpRules.filter((r) => !usedCmp.has(r.id));
  const matchedRestBase = /* @__PURE__ */ new Set();
  const matchedRestCmp = /* @__PURE__ */ new Set();
  for (const b of restBase) {
    const plausible = restCmp.filter(
      (c) => !matchedRestCmp.has(c.id) && (b.sourceRef && c.sourceRef && b.sourceRef === c.sourceRef || b.name === c.name && b.scope === c.scope && b.stepId === c.stepId)
    );
    if (plausible.length === 1) {
      const c = plausible[0];
      pairs.push({ key: `${b.id}!${c.id}`, base: b, cmp: c, status: "unmatched_spec" });
      matchedRestBase.add(b.id);
      matchedRestCmp.add(c.id);
    }
  }
  for (const b of restBase) {
    if (matchedRestBase.has(b.id)) continue;
    pairs.push({ key: `base:${b.id}`, base: b, status: "missing_spec" });
  }
  for (const c of restCmp) {
    if (matchedRestCmp.has(c.id)) continue;
    pairs.push({ key: `cmp:${c.id}`, cmp: c, status: "added_spec" });
  }
  return pairs;
}
function buildVersionDiffs(pairs, baseResults, cmpResults) {
  const diffs = [];
  for (const pair of pairs) {
    const { base, cmp } = pair;
    if (!base && !cmp) continue;
    const limitsEquivalent = normalizedLimitsEquivalent(base, cmp);
    const versionOrSourceChanged = Boolean(base && cmp && (ruleVersion(base) ?? "") !== (ruleVersion(cmp) ?? ""));
    const unitExpressionChanged = Boolean(base && cmp && base.unit !== cmp.unit);
    const numericPair = normalizeEngineeringPair(
      base ? { value: baseResults.get(base.id)?.actualValue, unit: base.unit } : void 0,
      cmp ? { value: cmpResults.get(cmp.id)?.actualValue, unit: cmp.unit } : void 0
    );
    const valueChanged = Boolean(
      numericPair && Math.abs(numericPair.delta) > 1e-9 * Math.max(1, Math.abs(numericPair.baseValue), Math.abs(numericPair.compareValue))
    );
    const kind = pair.status === "matched" ? classifySpecChange({ valueChanged, limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }) : "none";
    if (kind === "none" && pair.status !== "unmatched_spec") continue;
    diffs.push({
      ruleId: cmp?.id ?? base.id,
      ruleName: cmp?.name ?? base.name,
      baselineVersion: ruleVersion(base),
      compareVersion: ruleVersion(cmp),
      baselineSourceRef: base?.sourceRef,
      compareSourceRef: cmp?.sourceRef,
      baselineUnit: base?.unit,
      compareUnit: cmp?.unit,
      baselineLimitsText: formatLimits(base),
      compareLimitsText: formatLimits(cmp),
      kind,
      limitsEquivalent,
      engineeringValueChanged: valueChanged
    });
  }
  return diffs;
}

// src/features/profile/comparison/ngTrace.ts
function findFirstDivergenceStep(baselineTl, compareTl, nodeId, paramKey, upToStepId) {
  if (!baselineTl || !compareTl) return null;
  const baseById = new Map(baselineTl.steps.map((s) => [s.stepId, s]));
  for (const cs of compareTl.steps) {
    const bs = baseById.get(cs.stepId);
    const bNode = bs?.after.nodes[nodeId];
    const cNode = cs.after.nodes[nodeId];
    const bSpec = bNode?.specs?.[paramKey];
    const cSpec = cNode?.specs?.[paramKey];
    const bVal = bSpec?.designValue;
    const cVal = cSpec?.designValue;
    const pair = normalizeEngineeringPair(
      bVal !== void 0 ? { value: bVal, unit: bSpec.unit } : void 0,
      cVal !== void 0 ? { value: cVal, unit: cSpec.unit } : void 0
    );
    const incompatibleUnits = bVal !== void 0 && cVal !== void 0 && !pair;
    const diverged = pair ? Math.abs(pair.delta) > 1e-9 * Math.max(1, Math.abs(pair.baseValue), Math.abs(pair.compareValue)) : bVal !== cVal && !incompatibleUnits;
    if (diverged || bSpec?.unit !== cSpec?.unit) {
      if (incompatibleUnits) continue;
      return {
        stepId: cs.stepId,
        stepCode: cs.stepCode,
        stepName: cs.stepName,
        nodeName: cNode?.name ?? bNode?.name ?? nodeId,
        baseVal: pair?.baseValue ?? bVal,
        cmpVal: pair?.compareValue ?? cVal,
        unit: cSpec?.unit ?? bSpec?.unit ?? "nm",
        isManualOverride: cs.mode === "manual_override"
      };
    }
    if (upToStepId && cs.stepId === upToStepId) break;
  }
  return null;
}
function computeNgDiffAndTrace(baselineDoc, compareDoc, baselineTl, compareTl) {
  const baseSummary = evaluateAllDesignChecks(baselineDoc, baselineTl);
  const cmpSummary = evaluateAllDesignChecks(compareDoc, compareTl);
  const baseResultMap = new Map(baseSummary.results.map((r) => [r.ruleId, r]));
  const cmpResultMap = new Map(cmpSummary.results.map((r) => [r.ruleId, r]));
  const pairs = pairDesignRules(baselineDoc.designChecks ?? [], compareDoc.designChecks ?? []);
  const entries = [];
  const directSourceKeys = /* @__PURE__ */ new Set();
  let downstreamNgCount = 0;
  let missingSpecCount = 0;
  let addedSpecCount = 0;
  let disabledSpecCount = 0;
  let unmatchedSpecCount = 0;
  for (const pair of pairs) {
    const { base: baseRule, cmp: cmpRule } = pair;
    const baseRes = baseRule ? baseResultMap.get(baseRule.id) : void 0;
    const cmpRes = cmpRule ? cmpResultMap.get(cmpRule.id) : void 0;
    const baseStatus = baseRes?.status ?? "not_applicable";
    const cmpStatus = cmpRes?.status ?? "not_applicable";
    const bothInapplicable = baseStatus === "not_applicable" && cmpStatus === "not_applicable";
    if (bothInapplicable && pair.status === "matched") continue;
    const limitsEquivalent = normalizedLimitsEquivalent(baseRule, cmpRule);
    const versionOrSourceChanged = Boolean(
      baseRule && cmpRule && (ruleVersion(baseRule) ?? "") !== (ruleVersion(cmpRule) ?? "")
    );
    const unitExpressionChanged = Boolean(baseRule && cmpRule && baseRule.unit !== cmpRule.unit);
    const numericPair = normalizeEngineeringPair(
      baseRes ? { value: baseRes.actualValue, unit: baseRes.unit ?? baseRule?.unit } : void 0,
      cmpRes ? { value: cmpRes.actualValue, unit: cmpRes.unit ?? cmpRule?.unit } : void 0
    );
    const delta = numericPair?.delta;
    const deltaDisplay = delta !== void 0 && cmpRes ? formatDeltaNumber(delta, cmpRes.unit) : numericPair === null && baseRes && cmpRes ? "\u7121\u6CD5\u5B9A\u91CF\u6BD4\u8F03\uFF08\u55AE\u4F4D\u91CF\u7DB1\u4E0D\u7B26\uFF09" : void 0;
    let category = "pass_unchanged";
    let specMappingStatus = pair.status;
    let causeKind = "unknown";
    let causeSummary = cmpRes?.reason ?? baseRes?.reason ?? "";
    const rootCauseChain = [];
    const targetNodeIds = [...new Set((cmpRes?.sourceRefs ?? baseRes?.sourceRefs ?? []).map((s) => s.nodeId).filter((x) => Boolean(x)))];
    if (pair.status === "missing_spec") {
      missingSpecCount++;
      category = "needs_review";
      causeKind = "missing_data";
      causeSummary = `\u6BD4\u8F03\u65B9\u6848\u7F3A\u5C11\u539F\u6709\u898F\u683C\u300C${baseRule?.name ?? baseRule?.id}\u300D${baseStatus === "ng" ? "\uFF08\u539F\u70BA NG\uFF0C\u4E0D\u5F97\u4EE5\u5408\u683C\u6216\u89E3\u9664\u5448\u73FE\uFF09" : ""}\uFF0C\u9700\u4EBA\u5DE5\u6838\u5C0D\u6216\u88DC\u56DE\u898F\u5247`;
    } else if (pair.status === "unmatched_spec") {
      unmatchedSpecCount++;
      category = "needs_review";
      causeKind = "missing_data";
      causeSummary = "\u96D9\u65B9\u898F\u683C\u7121\u6CD5\u53EF\u9760\u5C0D\u61C9\uFF08\u8B58\u5225\u8207\u4F86\u6E90\u8B49\u64DA\u4E0D\u8DB3\uFF09\uFF0C\u5217\u70BA\u5F85\u6838\u5C0D\uFF0C\u4E0D\u731C\u6E2C\u914D\u5C0D\u4E5F\u7B97\u5DEE\u984D";
    } else if (pair.status === "added_spec") {
      addedSpecCount++;
      category = "needs_review";
      causeKind = "missing_data";
      causeSummary = `\u6BD4\u8F03\u65B9\u6848\u65B0\u589E\u898F\u683C\u300C${cmpRule?.name ?? cmpRule?.id}\u300D\uFF0C\u7121\u57FA\u6E96\u5C0D\u7167\uFF0C\u9700\u4EBA\u5DE5\u6838\u5C0D`;
    } else if (cmpRule?.enabled === false && baseStatus !== "not_applicable") {
      disabledSpecCount++;
      category = "needs_review";
      specMappingStatus = "disabled_spec";
      causeKind = "missing_data";
      causeSummary = `\u6BD4\u8F03\u65B9\u6848\u505C\u7528\u539F\u6709\u898F\u683C\u300C${baseRule?.name ?? baseRule?.id}\u300D${baseStatus === "ng" ? "\uFF08\u539F\u70BA NG\uFF0C\u505C\u7528\u4E0D\u4EE3\u8868\u89E3\u9664\uFF09" : ""}\uFF0C\u9700\u4EBA\u5DE5\u6838\u5C0D`;
    } else if (baseRule?.enabled === false && cmpStatus !== "not_applicable") {
      disabledSpecCount++;
      category = "needs_review";
      specMappingStatus = "disabled_spec";
      causeKind = "missing_data";
      causeSummary = "\u57FA\u6E96\u898F\u5247\u5DF2\u505C\u7528\u800C\u6BD4\u8F03\u7248\u555F\u7528\uFF0C\u9700\u4EBA\u5DE5\u6838\u5C0D\u751F\u6548\u7248\u672C\u8207\u5F71\u97FF";
    } else if (cmpRes?.status === "not_applicable") {
      continue;
    } else {
      if (cmpRes.status === "ng") {
        category = baseStatus === "ng" ? "persistent_ng" : "new_ng";
      } else if (baseStatus === "ng" && cmpRes.status === "pass") {
        category = "resolved_ng";
      } else if (cmpRes.status === "needs_review") {
        category = "needs_review";
      } else if (cmpRes.status === "insufficient_data") {
        category = "insufficient_data";
      }
      const specChanged = !limitsEquivalent;
      const valChanged = delta !== void 0 && Math.abs(delta) > 1e-9 * Math.max(1, Math.abs(numericPair.baseValue), Math.abs(numericPair.compareValue));
      const specChangeKind = classifySpecChange({
        valueChanged: valChanged,
        limitsEquivalent,
        versionOrSourceChanged,
        unitExpressionChanged
      });
      if (category === "insufficient_data") {
        causeKind = "missing_data";
        causeSummary = cmpRes.reason;
      } else if (category === "needs_review") {
        const hasManual = compareTl?.steps.some((s) => s.mode === "manual_override" && s.syncState === "needs_review");
        causeKind = hasManual ? "manual_override" : "missing_data";
        causeSummary = cmpRes.reason;
      } else if (category === "resolved_ng") {
        causeKind = "resolved";
        causeSummary = specChanged && !valChanged ? `\u898F\u683C\u754C\u9650\u8ABF\u6574\uFF08${formatLimits(baseRule)} \u2192 ${formatLimits(cmpRule)}\uFF09\uFF0C\u539F NG \u5DF2\u89E3\u9664` : `\u5DE5\u7A0B\u503C\u6539\u5584\uFF08${deltaDisplay ?? ""}\uFF09\uFF0C\u539F NG \u5DF2\u89E3\u9664`;
      } else if (specChangeKind === "version_only") {
        causeKind = "spec_version_change";
        causeSummary = `\u7D14 Design Check \u7248\u672C\u8B8A\u52D5\uFF08${ruleVersion(baseRule) ?? "\u2014"} \u2192 ${ruleVersion(cmpRule) ?? "\u2014"}\uFF09\uFF0C\u5DE5\u7A0B\u503C\u8207\u898F\u683C\u754C\u9650\u5747\u672A\u8B8A`;
        rootCauseChain.push({
          stepId: cmpRes.stepId,
          stepCode: cmpRes.stepCode,
          description: "Design Check \u7248\u672C / \u4F86\u6E90\u8B58\u5225\u8B8A\u66F4",
          evidence: `${ruleVersion(baseRule) ?? "\u2014"} \u2192 ${ruleVersion(cmpRule) ?? "\u2014"}`
        });
      } else if (specChangeKind === "unit_expression_only") {
        causeKind = "unknown";
        causeSummary = `\u7D14\u55AE\u4F4D\u8868\u9054\u5DEE\u7570\uFF08${unitGlyph3(baseRule.unit)} \u2194 ${unitGlyph3(cmpRule.unit)}\uFF09\uFF0C\u7D93\u63DB\u7B97\u5F8C\u5DE5\u7A0B\u503C\u8207\u754C\u9650\u7B49\u6548`;
      } else if (specChanged && !valChanged) {
        causeKind = "spec_version_change";
        causeSummary = `\u5DE5\u7A0B\u503C\u672A\u8B8A\uFF0C\u898F\u683C\u754C\u9650\u7531\u300C${formatLimits(baseRule)}\u300D\u8B8A\u66F4\u70BA\u300C${formatLimits(cmpRule)}\u300D`;
        rootCauseChain.push({
          stepId: cmpRes.stepId,
          stepCode: cmpRes.stepCode,
          description: "\u898F\u683C\u7248\u672C / \u5141\u6536\u754C\u9650\u8B8A\u66F4",
          evidence: `${formatLimits(baseRule)} \u2192 ${formatLimits(cmpRule)}`
        });
      } else if (valChanged || category === "new_ng" || category === "persistent_ng") {
        let tracedUpstream = false;
        let tracedDirect = false;
        let tracedManual = false;
        for (const sr of cmpRes.sourceRefs) {
          if (!sr.nodeId || !sr.paramKey) continue;
          const div = findFirstDivergenceStep(baselineTl, compareTl, sr.nodeId, sr.paramKey, cmpRes.stepId);
          if (!div) continue;
          const srcKey = `${div.stepId}:${sr.nodeId}:${sr.paramKey}`;
          directSourceKeys.add(srcKey);
          const valText = `${div.baseVal ?? "\u2014"} \u2192 ${div.cmpVal ?? "\u2014"} ${unitGlyph3(div.unit)}`;
          if (div.isManualOverride) {
            tracedManual = true;
            rootCauseChain.push({
              stepId: div.stepId,
              stepCode: div.stepCode,
              stepName: div.stepName,
              nodeId: sr.nodeId,
              nodeName: div.nodeName,
              paramKey: sr.paramKey,
              description: `\u4EBA\u5DE5\u8986\u5BEB\u7AD9\u9EDE ${div.stepCode} ${div.stepName}`,
              evidence: `${div.nodeName}.${sr.paramKey}: ${valText}`
            });
          } else if (cmpRes.scope === "final" || cmpRes.stepId && div.stepId !== cmpRes.stepId) {
            tracedUpstream = true;
            rootCauseChain.push({
              stepId: div.stepId,
              stepCode: div.stepCode,
              stepName: div.stepName,
              nodeId: sr.nodeId,
              nodeName: div.nodeName,
              paramKey: sr.paramKey,
              description: `\u4E0A\u6E38\u7AD9\u9EDE ${div.stepCode} ${div.stepName} \u76F4\u63A5\u4FEE\u6539\u9023\u52D5`,
              evidence: `${div.nodeName}.${sr.paramKey}: ${valText}\uFF08\u5F8C\u7E8C\u79FB\u9664/\u6C89\u7A4D\u8A2D\u5B9A\u672A\u8B8A\uFF09`
            });
          } else {
            tracedDirect = true;
            rootCauseChain.push({
              stepId: div.stepId,
              stepCode: div.stepCode,
              stepName: div.stepName,
              nodeId: sr.nodeId,
              nodeName: div.nodeName,
              paramKey: sr.paramKey,
              description: `\u672C\u7AD9 ${div.stepCode} \u76F4\u63A5\u4FEE\u6539`,
              evidence: `${div.nodeName}.${sr.paramKey}: ${valText}`
            });
          }
        }
        if (tracedManual) {
          causeKind = "manual_override";
          causeSummary = `\u4E0A\u6E38\u4EBA\u5DE5\u8986\u5BEB\u7AD9\u5C0E\u81F4\uFF08${rootCauseChain.map((c) => c.evidence).join("\uFF1B")}\uFF09`;
        } else if (tracedUpstream) {
          causeKind = "upstream_propagation";
          if (category === "new_ng" || category === "persistent_ng") downstreamNgCount++;
          causeSummary = `\u4E0A\u6E38\u9023\u52D5\u8D85\u9650\uFF1A${rootCauseChain.map((c) => `${c.stepCode ?? ""} ${c.evidence}`).join("\uFF1B")}`;
        } else if (tracedDirect) {
          causeKind = "direct_edit";
          causeSummary = `\u672C\u7AD9\u76F4\u63A5\u4FEE\u6539\uFF1A${rootCauseChain.map((c) => c.evidence).join("\uFF1B")}`;
        } else if (specChanged) {
          causeKind = "spec_version_change";
          causeSummary = `\u898F\u683C\u754C\u9650\u8B8A\u66F4\uFF08${formatLimits(baseRule)} \u2192 ${formatLimits(cmpRule)}\uFF09`;
        } else {
          causeKind = "unknown";
          causeSummary = `${cmpRes.reason}\uFF08\u67E5\u7121\u660E\u78BA\u4E0A\u6E38\u8B8A\u66F4\u4F9D\u64DA\uFF0C\u4E0D\u81EA\u884C\u63A8\u8AD6\u56E0\u679C\uFF09`;
        }
      }
      entries.push({
        ruleId: cmpRes.ruleId,
        ruleName: cmpRes.ruleName,
        scope: cmpRes.scope,
        stepId: cmpRes.stepId,
        stepCode: cmpRes.stepCode,
        sectionId: cmpRes.sectionId,
        category,
        causeKind,
        causeSummary,
        baselineStatus: baseStatus,
        compareStatus: cmpStatus,
        baselineValue: numericPair?.baseValue ?? baseRes?.actualValue,
        compareValue: cmpRes.actualValue,
        unit: cmpRes.unit,
        delta,
        deltaDisplay,
        violationAmount: cmpRes.violationAmount,
        violationSide: cmpRes.violationSide,
        baselineLimitsText: formatLimits(baseRule),
        compareLimitsText: formatLimits(cmpRule),
        baselineSpecVersion: ruleVersion(baseRule),
        compareSpecVersion: ruleVersion(cmpRule),
        specChangeKind,
        specMappingStatus,
        rootCauseChain,
        targetNodeIds
      });
      continue;
    }
    entries.push({
      ruleId: cmpRule?.id ?? baseRule.id,
      ruleName: cmpRule?.name ?? baseRule.name,
      scope: cmpRule?.scope ?? baseRule.scope,
      stepId: cmpRule?.stepId ?? baseRule.stepId,
      stepCode: cmpRes?.stepCode ?? baseRes?.stepCode,
      sectionId: cmpRes?.sectionId ?? baseRes?.sectionId,
      category,
      causeKind,
      causeSummary,
      baselineStatus: baseStatus,
      compareStatus: cmpStatus,
      baselineValue: numericPair?.baseValue ?? baseRes?.actualValue,
      compareValue: cmpRes?.actualValue,
      unit: cmpRes?.unit ?? baseRes?.unit ?? cmpRule?.unit ?? baseRule.unit,
      delta,
      deltaDisplay,
      violationAmount: cmpRes?.violationAmount ?? baseRes?.violationAmount,
      violationSide: cmpRes?.violationSide ?? baseRes?.violationSide,
      baselineLimitsText: formatLimits(baseRule),
      compareLimitsText: cmpRule?.enabled === false ? `${formatLimits(cmpRule)}\uFF08\u5DF2\u505C\u7528\uFF09` : formatLimits(cmpRule),
      baselineSpecVersion: ruleVersion(baseRule),
      compareSpecVersion: ruleVersion(cmpRule),
      specChangeKind: classifySpecChange({
        limitsEquivalent,
        versionOrSourceChanged,
        unitExpressionChanged
      }),
      specMappingStatus,
      rootCauseChain,
      targetNodeIds
    });
  }
  const newNg = entries.filter((e) => e.category === "new_ng").length;
  const persistentNg = entries.filter((e) => e.category === "persistent_ng").length;
  const resolvedNg = entries.filter((e) => e.category === "resolved_ng").length;
  const needsReview = entries.filter((e) => e.category === "needs_review").length;
  const insufficientData = entries.filter((e) => e.category === "insufficient_data").length;
  const directEditCount = directSourceKeys.size;
  const parts = [];
  if (newNg) parts.push(`\u65B0\u589E NG ${newNg}`);
  if (persistentNg) parts.push(`\u6301\u7E8C NG ${persistentNg}`);
  if (resolvedNg) parts.push(`\u5DF2\u89E3\u9664 NG ${resolvedNg}`);
  if (needsReview) parts.push(`\u5F85\u78BA\u8A8D ${needsReview}`);
  if (insufficientData) parts.push(`\u8CC7\u6599\u4E0D\u8DB3 ${insufficientData}`);
  const missingParts = [];
  if (missingSpecCount) missingParts.push(`\u7F3A\u5C11\u539F\u6709\u898F\u683C ${missingSpecCount}`);
  if (disabledSpecCount) missingParts.push(`\u505C\u7528 ${disabledSpecCount}`);
  if (unmatchedSpecCount) missingParts.push(`\u7121\u6CD5\u5C0D\u61C9 ${unmatchedSpecCount}`);
  if (addedSpecCount) missingParts.push(`\u65B0\u589E\u898F\u683C ${addedSpecCount}`);
  const detail = missingParts.length ? `\uFF08${missingParts.join(" \xB7 ")}\uFF09` : "";
  const banner = parts.length ? `${parts.join(" \xB7 ")}${detail}` : "\u7121\u65B0\u589E\u5DE5\u7A0B\u898F\u683C\u7570\u5E38";
  return {
    entries,
    summary: {
      newNg,
      persistentNg,
      resolvedNg,
      needsReview,
      insufficientData,
      missingSpecCount,
      addedSpecCount,
      disabledSpecCount,
      unmatchedSpecCount,
      directEditCount,
      downstreamNgCount,
      banner
    },
    versionDiffs: buildVersionDiffs(pairs, baseResultMap, cmpResultMap)
  };
}

// src/features/profile/comparison/engine.ts
function emptySnapshot() {
  return { nodeIds: [], nodes: {}, bindings: [] };
}
function summarizeNodeDiffs(diffs) {
  return {
    added: diffs.filter((d) => d.status === "added").length,
    removed: diffs.filter((d) => d.status === "removed").length,
    modified: diffs.filter((d) => d.status === "geometry_changed" || d.status === "material_changed" || d.status === "engineering_changed").length,
    styleOnly: diffs.filter((d) => d.status === "style_only").length
  };
}
function buildFinalDiff(baselineSnap, compareSnap) {
  const nodeDiffs = diffSnapshots2(baselineSnap, compareSnap);
  const structuralChangeCount = nodeDiffs.filter((d) => d.isStructuralChange).length;
  const styleOnlyChangeCount = nodeDiffs.filter((d) => d.status === "style_only").length;
  const hasEngineeringChanges = structuralChangeCount > 0;
  let summaryText = "\u5DE5\u7A0B\u53C3\u6578\u8207\u7D50\u69CB\u7121\u8B8A\u66F4";
  if (structuralChangeCount > 0) {
    const s = summarizeNodeDiffs(nodeDiffs);
    const parts = [];
    if (s.added) parts.push(`\u65B0\u589E ${s.added}`);
    if (s.removed) parts.push(`\u79FB\u9664 ${s.removed}`);
    if (s.modified) parts.push(`\u5E7E\u4F55/\u5DE5\u7A0B\u8B8A\u66F4 ${s.modified}`);
    if (s.styleOnly) parts.push(`\u50C5\u986F\u793A\u8ABF\u6574 ${s.styleOnly}`);
    summaryText = parts.join(" \xB7 ");
  } else if (styleOnlyChangeCount > 0) {
    summaryText = `\u5DE5\u7A0B\u53C3\u6578\u7121\u8B8A\u66F4\uFF08\u50C5 ${styleOnlyChangeCount} \u9805\u986F\u793A/\u6A19\u8A3B\u4F4D\u7F6E\u8ABF\u6574\uFF09`;
  }
  return {
    baselineSnapshot: baselineSnap,
    compareSnapshot: compareSnap,
    nodeDiffs,
    structuralChangeCount,
    styleOnlyChangeCount,
    hasEngineeringChanges,
    summaryText
  };
}
function buildStepDiffEntries(baseSteps, cmpSteps, baseTl, cmpTl, sectionMatched) {
  const entries = [];
  const baseById = new Map(baseSteps.map((s) => [s.id, s]));
  const baseByCodeName = /* @__PURE__ */ new Map();
  for (const s of baseSteps) {
    const k = `${s.stepCode}::${s.name}`;
    const arr = baseByCodeName.get(k) ?? [];
    arr.push(s);
    baseByCodeName.set(k, arr);
  }
  const usedBase = /* @__PURE__ */ new Set();
  const pairForCompare = (cs) => {
    if (baseById.has(cs.id) && !usedBase.has(cs.id)) return baseById.get(cs.id);
    if (cs.sourceKey) {
      const m = baseSteps.filter((b) => !usedBase.has(b.id) && b.sourceKey === cs.sourceKey);
      if (m.length === 1) return m[0];
    }
    const ck = `${cs.stepCode}::${cs.name}`;
    const cands = (baseByCodeName.get(ck) ?? []).filter((b) => !usedBase.has(b.id));
    const cmpSame = cmpSteps.filter((x) => `${x.stepCode}::${x.name}` === ck);
    if (cands.length === 1 && cmpSame.length === 1) return cands[0];
    return void 0;
  };
  for (const cs of cmpSteps) {
    const bs = pairForCompare(cs);
    const cState = cmpTl?.byStepId[cs.id];
    if (!bs) {
      const nodeDiffs2 = cState ? diffSnapshots2(emptySnapshot(), cState.after) : [];
      entries.push({
        stepKey: `cmp:${cs.id}`,
        compareStepId: cs.id,
        stepCode: cs.stepCode,
        stepName: cs.name,
        status: "added",
        compareOrder: cs.order,
        sectionStatus: sectionMatched ? "matched" : "missing_baseline_section",
        hasConfigChange: true,
        hasGeometryChange: nodeDiffs2.some((d) => d.isStructuralChange),
        hasMaterialChange: false,
        hasSpecChange: false,
        hasStyleOnlyChange: false,
        isManualOverride: cState?.mode === "manual_override",
        isIndependentBranch: Boolean(cs.sections[cmpTl?.sectionId ?? ""]?.independentBranch),
        isPending: Boolean(cState?.isPending),
        changeTags: ["\u65B0\u589E\u7AD9\u9EDE"],
        summary: `\u6BD4\u8F03\u65B9\u6848\u65B0\u589E\u7AD9\u9EDE #${cs.order}`,
        nodeDiffs: nodeDiffs2,
        nodeDiffSummary: summarizeNodeDiffs(nodeDiffs2),
        compareSnapshot: cState?.after
      });
      continue;
    }
    usedBase.add(bs.id);
    const bState = baseTl?.byStepId[bs.id];
    const nodeDiffs = bState && cState ? diffSnapshots2(bState.after, cState.after) : [];
    const ndSum = summarizeNodeDiffs(nodeDiffs);
    const hasConfigChange = bs.stepCode !== cs.stepCode || bs.name !== cs.name || JSON.stringify(bs.rawParams ?? null) !== JSON.stringify(cs.rawParams ?? null) || (bs.rawUnit ?? "") !== (cs.rawUnit ?? "") || bState?.mode !== cState?.mode;
    const hasGeometryChange = nodeDiffs.some((d) => d.status === "added" || d.status === "removed" || d.status === "geometry_changed");
    const hasMaterialChange = nodeDiffs.some((d) => d.status === "material_changed");
    const hasSpecChange = nodeDiffs.some((d) => d.status === "engineering_changed");
    const hasStyleOnlyChange = !hasGeometryChange && !hasMaterialChange && !hasSpecChange && ndSum.styleOnly > 0;
    const moved = bs.order !== cs.order;
    const changeTags = [];
    if (moved) changeTags.push(`\u9806\u5E8F #${bs.order}\u2192#${cs.order}`);
    if (hasConfigChange) changeTags.push("\u7AD9\u9EDE\u8A2D\u5B9A\u8B8A\u66F4");
    if (hasGeometryChange) changeTags.push("\u5E7E\u4F55\u8B8A\u66F4");
    if (hasMaterialChange) changeTags.push("\u6750\u6599\u8B8A\u66F4");
    if (hasSpecChange) changeTags.push("\u898F\u683C/\u8A2D\u8A08\u503C\u8B8A\u66F4");
    if (hasStyleOnlyChange) changeTags.push("\u50C5\u986F\u793A\u8ABF\u6574");
    const isIndepBranch = Boolean(
      cs.sections[cmpTl?.sectionId ?? ""]?.independentBranch || bs.sections[baseTl?.sectionId ?? ""]?.independentBranch
    );
    if (cState?.mode === "manual_override") changeTags.push("\u4EBA\u5DE5\u8986\u5BEB");
    if (isIndepBranch) changeTags.push("\u7368\u7ACB\u5206\u652F");
    if (cState?.isPending) changeTags.push("\u5F85\u88DC");
    const status = hasConfigChange || hasGeometryChange || hasMaterialChange || hasSpecChange || hasStyleOnlyChange ? "modified" : moved ? "moved" : "unchanged";
    entries.push({
      stepKey: bs.id,
      baselineStepId: bs.id,
      compareStepId: cs.id,
      stepCode: cs.stepCode,
      stepName: cs.name,
      status,
      baselineOrder: bs.order,
      compareOrder: cs.order,
      sectionStatus: sectionMatched ? "matched" : "missing_compare_section",
      hasConfigChange,
      hasGeometryChange,
      hasMaterialChange,
      hasSpecChange,
      hasStyleOnlyChange,
      isManualOverride: cState?.mode === "manual_override" || bState?.mode === "manual_override",
      isIndependentBranch: isIndepBranch,
      isPending: Boolean(cState?.isPending),
      changeTags,
      summary: changeTags.length ? changeTags.join(" \xB7 ") : "\u7121\u8B8A\u66F4",
      nodeDiffs,
      nodeDiffSummary: ndSum,
      baselineSnapshot: bState?.after,
      compareSnapshot: cState?.after
    });
  }
  for (const bs of baseSteps) {
    if (usedBase.has(bs.id)) continue;
    const bState = baseTl?.byStepId[bs.id];
    const nodeDiffs = bState ? diffSnapshots2(bState.after, emptySnapshot()) : [];
    entries.push({
      stepKey: `base:${bs.id}`,
      baselineStepId: bs.id,
      stepCode: bs.stepCode,
      stepName: bs.name,
      status: "removed",
      baselineOrder: bs.order,
      sectionStatus: sectionMatched ? "matched" : "missing_compare_section",
      hasConfigChange: true,
      hasGeometryChange: nodeDiffs.some((d) => d.isStructuralChange),
      hasMaterialChange: false,
      hasSpecChange: false,
      hasStyleOnlyChange: false,
      isManualOverride: bState?.mode === "manual_override",
      isIndependentBranch: Boolean(bs.sections[baseTl?.sectionId ?? ""]?.independentBranch),
      isPending: Boolean(bState?.isPending),
      changeTags: ["\u57FA\u6E96\u7368\u6709 / \u5DF2\u79FB\u9664"],
      summary: `\u6BD4\u8F03\u65B9\u6848\u7F3A\u5C11\u6B64\u7AD9\u9EDE\uFF08\u539F #${bs.order}\uFF09`,
      nodeDiffs,
      nodeDiffSummary: summarizeNodeDiffs(nodeDiffs),
      baselineSnapshot: bState?.after
    });
  }
  return entries;
}
function compareVariantsInDocument(doc, baselineVariantId, compareVariantId, sectionId) {
  const t0 = Date.now();
  const flow = doc.processFlow;
  if (!flow) {
    return compareDocuments(doc, doc);
  }
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id;
  const secDef = flow.sections.find((s) => s.id === secId);
  const baseVar = flow.variants.find((v) => v.id === baselineVariantId) ?? flow.variants[0];
  const cmpVar = flow.variants.find((v) => v.id === compareVariantId) ?? flow.variants[flow.variants.length - 1];
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0];
  const baseTl = resolveFlowWithBus(doc, secId, baseVar?.id);
  const cmpTl = resolveFlowWithBus(doc, secId, cmpVar?.id);
  const sorted = getSortedSteps(flow);
  const stepDiffs = buildStepDiffEntries(sorted, sorted, baseTl, cmpTl, Boolean(secDef));
  const baseFinal = baseTl?.finalView.snapshot ?? emptySnapshot();
  const cmpFinal = cmpTl?.finalView.snapshot ?? emptySnapshot();
  const finalDiff = buildFinalDiff(baseFinal, cmpFinal);
  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(baseFinal, cmpFinal, {
    stepId: "final",
    stepCode: "Final",
    sectionId: secId,
    sectionMatched: Boolean(secDef),
    baselineAb: ab,
    compareAb: ab
  });
  const ng = computeNgDiffAndTrace(doc, doc, baseTl, cmpTl);
  const baselineRef = {
    kind: "variant",
    label: baseVar?.name ?? "Baseline",
    docId: doc.id,
    variantId: baseVar?.id,
    variantName: baseVar?.name,
    sectionId: secId,
    sectionName: secDef?.name,
    phase: "final"
  };
  const compareRef = {
    kind: "variant",
    label: cmpVar?.name ?? "Compare",
    docId: doc.id,
    variantId: cmpVar?.id,
    variantName: cmpVar?.name,
    sectionId: secId,
    sectionName: secDef?.name,
    phase: "final"
  };
  const changedStepsCount = stepDiffs.filter((s) => s.status !== "unchanged").length;
  const summaryText = `${baselineRef.label} vs ${compareRef.label}\uFF08${secDef?.name ?? "\u9810\u8A2D\u5207\u9762"}\uFF09\xB7 \u7570\u52D5\u7AD9 ${changedStepsCount} \xB7 ${finalDiff.summaryText} \xB7 ${ng.summary.banner}`;
  return {
    baseline: baselineRef,
    compare: compareRef,
    sectionId: secId,
    sectionName: secDef?.name,
    sectionMatched: Boolean(secDef),
    stepDiffs,
    finalDiff,
    engineeringDiffs,
    ngDiffs: ng.entries,
    ngSummary: ng.summary,
    designCheckVersionDiffs: ng.versionDiffs,
    summaryText,
    computedAtMs: Date.now() - t0
  };
}
function compareStepBeforeAfter(doc, stepId, sectionId, variantId) {
  const t0 = Date.now();
  const flow = doc.processFlow;
  const secId = sectionId ?? flow?.activeSectionId ?? flow?.sections[0]?.id;
  const secDef = flow?.sections.find((s) => s.id === secId);
  const activeVar = flow ? getActiveVariant(flow, variantId) : void 0;
  const tl = resolveFlowWithBus(doc, secId, activeVar?.id);
  const st = tl?.byStepId[stepId];
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0];
  const beforeSnap = st?.before ?? emptySnapshot();
  const afterSnap = st?.after ?? emptySnapshot();
  const finalDiff = buildFinalDiff(beforeSnap, afterSnap);
  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(beforeSnap, afterSnap, {
    stepId,
    stepCode: st?.stepCode,
    sectionId: secId,
    sectionMatched: Boolean(st),
    baselineAb: ab,
    compareAb: ab
  });
  const stepRules = (doc.designChecks ?? []).filter(
    (r) => (r.scope === "step_before" || r.scope === "step_after") && r.stepId === stepId && r.enabled !== false && (!r.sectionId || r.sectionId === secId)
  );
  const scopedDoc = { ...doc, designChecks: stepRules };
  const scopedNg = computeNgDiffAndTrace(scopedDoc, scopedDoc, tl, tl);
  const fullFlowNgCount = evaluateAllDesignChecks(doc, tl).ngCount;
  const stepNgCount = evaluateAllDesignChecks(scopedDoc, tl).ngCount;
  const downstreamImpact = analyzeUpstreamImpact(doc, stepId, secId ?? "", activeVar?.id);
  const stepScope = {
    stepId,
    stepCode: st?.stepCode,
    stepName: st?.stepName,
    sectionId: secId,
    beforeRuleCount: stepRules.filter((r) => r.scope === "step_before").length,
    afterRuleCount: stepRules.filter((r) => r.scope === "step_after").length,
    downstreamImpactSummary: downstreamImpact?.summaryText,
    fullFlowExistingNgCount: Math.max(0, fullFlowNgCount - stepNgCount),
    note: "\u672C\u7AD9\u9032\u51FA\u7AD9\u50C5\u7D0D\u5165\u672C\u7AD9\u5728\u6307\u5B9A\u5207\u9762\u4E4B Before\uFF0FAfter \u898F\u5247\uFF1B\u4E0B\u6E38\u5F71\u97FF\u8207\u5168\u6D41\u7A0B\u65E2\u6709 NG \u5206\u5217\uFF0C\u4E0D\u6B78\u70BA\u672C\u7AD9\u7D50\u679C"
  };
  const stepLabel = st ? `${st.stepCode} ${st.stepName}` : stepId;
  return {
    baseline: { kind: "step_phase", label: `${stepLabel}\uFF08\u9032\u7AD9\uFF09`, docId: doc.id, stepId, stepCode: st?.stepCode, sectionId: secId, sectionName: secDef?.name, phase: "before" },
    compare: { kind: "step_phase", label: `${stepLabel}\uFF08\u51FA\u7AD9\uFF09`, docId: doc.id, stepId, stepCode: st?.stepCode, sectionId: secId, sectionName: secDef?.name, phase: "after" },
    sectionId: secId,
    sectionName: secDef?.name,
    sectionMatched: Boolean(st),
    sectionWarning: st ? void 0 : `\u627E\u4E0D\u5230\u7AD9\u9EDE ${stepId}`,
    stepDiffs: [],
    finalDiff,
    engineeringDiffs,
    ngDiffs: scopedNg.entries,
    ngSummary: scopedNg.summary,
    designCheckVersionDiffs: scopedNg.versionDiffs,
    stepScope,
    summaryText: `${stepLabel} \u9032\u7AD9 vs \u51FA\u7AD9 \xB7 ${finalDiff.summaryText} \xB7 \u672C\u7AD9\u898F\u5247 ${stepRules.length} \u9805 \xB7 \u5168\u6D41\u7A0B\u5176\u4ED6\u65E2\u6709 NG ${stepScope.fullFlowExistingNgCount} \u9805\uFF08\u672A\u4F75\u5165\u672C\u7AD9\uFF09`,
    computedAtMs: Date.now() - t0
  };
}
function compareDocuments(baselineDoc, compareDoc, opts) {
  const t0 = Date.now();
  const bFlow = baselineDoc.processFlow;
  const cFlow = compareDoc.processFlow;
  const bSecId = opts?.sectionId ?? bFlow?.activeSectionId ?? bFlow?.sections[0]?.id;
  const cSecId = opts?.sectionId ?? cFlow?.activeSectionId ?? cFlow?.sections[0]?.id;
  const bSecDef = bFlow?.sections.find((s) => s.id === bSecId);
  const cSecDef = cFlow?.sections.find((s) => s.id === cSecId) ?? (bSecDef ? cFlow?.sections.find((s) => s.name === bSecDef.name) : void 0);
  const sectionMatched = bFlow && cFlow ? Boolean(bSecDef && cSecDef) : true;
  const sectionWarning = !sectionMatched ? `\u5207\u9762\u4E0D\u5C0D\u61C9\uFF08\u57FA\u6E96\u300C${bSecDef?.name ?? bSecId ?? "\u7121"}\u300Dvs \u6BD4\u8F03\u300C${cSecDef?.name ?? cSecId ?? "\u7121"}\u300D\uFF09\uFF0C\u7981\u6B62\u81C6\u914D\u5B9A\u91CF\u5DEE\u984D` : void 0;
  const baseTl = bFlow ? resolveFlowWithBus(baselineDoc, bSecDef?.id, opts?.baselineVariantId) : null;
  const cmpTl = cFlow ? resolveFlowWithBus(compareDoc, cSecDef?.id, opts?.compareVariantId) : null;
  const baseAb = baselineDoc.artboards.find((a) => a.id === (bSecDef?.baseArtboardId ?? baselineDoc.activeArtboardId)) ?? baselineDoc.artboards[0];
  const cmpAb = compareDoc.artboards.find((a) => a.id === (cSecDef?.baseArtboardId ?? compareDoc.activeArtboardId)) ?? compareDoc.artboards[0];
  const baseFinal = baseTl ? baseTl.finalView.snapshot : extractSnapshotFromArtboard(baselineDoc, baseAb?.id ?? "");
  const cmpFinal = cmpTl ? cmpTl.finalView.snapshot : extractSnapshotFromArtboard(compareDoc, cmpAb?.id ?? "");
  const stepDiffs = bFlow && cFlow ? buildStepDiffEntries(getSortedSteps(bFlow), getSortedSteps(cFlow), baseTl, cmpTl, sectionMatched) : [];
  const finalDiff = buildFinalDiff(baseFinal, cmpFinal);
  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(baseFinal, cmpFinal, {
    stepId: "final",
    stepCode: "Final",
    sectionId: cSecDef?.id ?? bSecDef?.id,
    sectionMatched,
    baselineAb: baseAb,
    compareAb: cmpAb
  });
  const ng = computeNgDiffAndTrace(baselineDoc, compareDoc, baseTl, cmpTl);
  const baselineRef = {
    kind: "document",
    label: opts?.baselineLabel ?? baselineDoc.name,
    docId: baselineDoc.id,
    sectionId: bSecDef?.id,
    sectionName: bSecDef?.name,
    phase: "final"
  };
  const compareRef = {
    kind: "document",
    label: opts?.compareLabel ?? compareDoc.name,
    docId: compareDoc.id,
    sectionId: cSecDef?.id,
    sectionName: cSecDef?.name,
    phase: "final"
  };
  return {
    baseline: baselineRef,
    compare: compareRef,
    sectionId: cSecDef?.id ?? bSecDef?.id,
    sectionName: cSecDef?.name ?? bSecDef?.name,
    sectionMatched,
    sectionWarning,
    stepDiffs,
    finalDiff,
    engineeringDiffs,
    ngDiffs: ng.entries,
    ngSummary: ng.summary,
    designCheckVersionDiffs: ng.versionDiffs,
    summaryText: `${baselineRef.label} vs ${compareRef.label} \xB7 ${finalDiff.summaryText} \xB7 ${ng.summary.banner}`,
    computedAtMs: Date.now() - t0
  };
}

// src/features/profile/headless/schema.ts
var COMMAND_SCHEMAS = [
  {
    type: "doc.rename",
    description: "\u91CD\u65B0\u547D\u540D\u5256\u9762\u6587\u4EF6",
    aiAllowed: false,
    required: ["name"],
    properties: { name: { type: "string", description: "\u65B0\u6587\u4EF6\u540D\u7A31" } }
  },
  {
    type: "doc.set_scale_mode",
    description: "\u5207\u63DB\u756B\u677F\u6BD4\u4F8B\u6A21\u5F0F (schematic | calibrated | engineering_schematic)",
    aiAllowed: false,
    required: ["scaleMode"],
    properties: {
      artboardId: { type: "string", description: "\u76EE\u6A19\u756B\u677F ID\uFF08\u7701\u7565\u5247\u70BA\u76EE\u524D\u756B\u677F\uFF09" },
      scaleMode: { type: "string", description: "\u6BD4\u4F8B\u6A21\u5F0F" }
    }
  },
  {
    type: "doc.create_artboard",
    description: "\u5EFA\u7ACB\u6216\u8907\u88FD\u756B\u677F\uFF08\u5B8C\u6574\u91CD\u5EFA\u5167\u90E8\u5F15\u7528\u8207 bindings\uFF1BAI \u53EF\u7528\u4F86\u5EFA\u7ACB\u591A\u7AD9\u95DC\u9375\u5256\u9762\u756B\u677F\uFF0C\u4E0A\u9650 20 \u5F35\uFF09",
    aiAllowed: true,
    required: ["name"],
    properties: {
      name: { type: "string", description: "\u756B\u677F\u540D\u7A31" },
      copyFromId: { type: "string", description: "\u4F86\u6E90\u756B\u677F ID\uFF08\u9078\u586B\uFF09" },
      scaleMode: { type: "string", description: "\u6BD4\u4F8B\u6A21\u5F0F\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "doc.rename_artboard",
    description: "\u91CD\u65B0\u547D\u540D\u756B\u677F\u6216\u526F\u6A19",
    aiAllowed: false,
    required: ["artboardId", "name"],
    properties: {
      artboardId: { type: "string", description: "\u756B\u677F ID" },
      name: { type: "string", description: "\u65B0\u540D\u7A31" },
      subtitle: { type: "string", description: "\u526F\u6A19\u984C\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "doc.delete_artboard",
    description: "\u522A\u9664\u756B\u677F\uFF08\u4FDD\u8B77\u6700\u5F8C\u756B\u677F\u8207\u53D7\u4FDD\u8B77\u4F86\u6E90\u7BC0\u9EDE\uFF09",
    aiAllowed: false,
    required: ["artboardId"],
    properties: { artboardId: { type: "string", description: "\u756B\u677F ID" } }
  },
  {
    type: "doc.auto_tidy",
    description: "\u6574\u7406\u5716\u9762\u6A19\u8A3B\u907F\u8B93\u8207\u5EA7\u6A19\u5C0D\u9F4A\uFF08\u4E0D\u6539\u5DE5\u7A0B\u5C3A\u5BF8\uFF09",
    aiAllowed: false,
    required: [],
    properties: { artboardId: { type: "string", description: "\u76EE\u6A19\u756B\u677F ID\uFF08\u9078\u586B\uFF09" } }
  },
  {
    type: "style.set_publication",
    description: "\u5207\u63DB\u51FA\u7248\u98A8\u683C (corporate | ieee | cad | monochrome)",
    aiAllowed: false,
    required: ["preset"],
    properties: { preset: { type: "string", description: "\u51FA\u7248\u98A8\u683C\u540D\u7A31" } }
  },
  {
    type: "node.add",
    description: "\u76EE\u524D\u756B\u677F\u65B0\u589E layer\u3001implant\u3001trench\u3001path\uFF08\u81EA\u7531\u591A\u908A\u5F62\uFF0FB\xE9zier \u66F2\u7DDA\uFF0C2\u2013256 \u9328\u9EDE\uFF0C\u9069\u5408 LOCOS \u9CE5\u5634\u8207\u5171\u5F62 ONO/TEOS \u5305\u8986\u5C64\uFF09\u3001dimension \u6216 callout\u3002\u5DE5\u7A0B\u898F\u683C\u4EE5 spec.set \u53E6\u52A0",
    aiAllowed: true,
    required: ["node"],
    properties: {
      node: { type: "object", description: "\u5B8C\u6574 ProfileNode \u7269\u4EF6" },
      artboardId: { type: "string", description: "\u76EE\u6A19\u756B\u677F ID\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "node.update",
    description: "\u5C40\u90E8\u66F4\u65B0\u7BC0\u9EDE\u5C6C\u6027\uFF08\u53D7\u4FDD\u8B77\u4F86\u6E90\u7BC0\u9EDE\u5C07\u56DE\u50B3 PROVENANCE_PROTECTED\uFF09",
    aiAllowed: true,
    required: ["id", "patch"],
    properties: {
      id: { type: "string", description: "\u7BC0\u9EDE ID" },
      patch: { type: "object", description: "\u50C5\u53EF\u8B8A\u66F4\u9078\u53D6\u7269\u4EF6\u7684\u6578\u503C\u3001\u6750\u6599\u3001\u6A19\u8A3B\u548C\u5C40\u90E8\u958B\u95DC\uFF0C\u7981\u6B62\u4F86\u6E90\u3001\u9396\u3001\u8B58\u5225\u3001\u898F\u683C\u3001\u4F9D\u9644\u8207\u6A21\u7D44\u6B04\u4F4D" }
    }
  },
  {
    type: "node.delete",
    description: "\u522A\u9664\u6307\u5B9A\u7BC0\u9EDE\u4E26\u6E05\u7406\u95DC\u806F bindings",
    aiAllowed: false,
    required: ["ids"],
    properties: { ids: { type: "array", description: "\u7BC0\u9EDE ID \u9663\u5217" } }
  },
  {
    type: "node.duplicate",
    description: "\u8907\u88FD\u7BC0\u9EDE\u8207\u7FA4\u7D44\u5B50\u5716\u4E26\u5B8C\u6574\u91CD\u5EFA\u5167\u90E8\u5F15\u7528",
    aiAllowed: false,
    required: ["ids"],
    properties: {
      ids: { type: "array", description: "\u4F86\u6E90\u7BC0\u9EDE ID \u9663\u5217" },
      offsetX: { type: "number", description: "X \u504F\u79FB\u91CF" },
      offsetY: { type: "number", description: "Y \u504F\u79FB\u91CF" }
    }
  },
  {
    type: "node.array_horizontal",
    description: "\u6C34\u5E73\u7B49\u8DDD\u9663\u5217\u8907\u88FD\u7D50\u69CB",
    aiAllowed: false,
    required: ["ids", "count", "pitch"],
    properties: {
      ids: { type: "array", description: "\u7BC0\u9EDE ID \u9663\u5217" },
      count: { type: "number", description: "\u8907\u88FD\u7D44\u6578 (1..20)" },
      pitch: { type: "number", description: "\u6C34\u5E73\u9593\u8DDD" }
    }
  },
  {
    type: "node.mirror_horizontal",
    description: "\u6CBF\u8EF8\u7DDA\u6C34\u5E73\u93E1\u5C04\u7D50\u69CB",
    aiAllowed: false,
    required: ["ids"],
    properties: {
      ids: { type: "array", description: "\u7BC0\u9EDE ID \u9663\u5217" },
      axisX: { type: "number", description: "\u93E1\u5C04\u8EF8 X \u5EA7\u6A19\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "node.group",
    description: "\u5C07\u591A\u500B\u7BC0\u9EDE\u7D44\u6210\u7FA4\u7D44",
    aiAllowed: false,
    required: ["ids"],
    properties: {
      ids: { type: "array", description: "\u81F3\u5C11 2 \u500B\u7BC0\u9EDE ID" },
      name: { type: "string", description: "\u7FA4\u7D44\u540D\u7A31\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "node.ungroup",
    description: "\u89E3\u6563\u6307\u5B9A\u7FA4\u7D44",
    aiAllowed: false,
    required: ["groupId"],
    properties: { groupId: { type: "string", description: "\u7FA4\u7D44 ID" } }
  },
  {
    type: "node.boolean",
    description: "Clipper2 \u5E03\u6797\u904B\u7B97 (union | subtract | intersect | exclude)\uFF1BAI \u50C5\u9650\u64CD\u4F5C\u76EE\u524D\u756B\u677F\u4E2D\u672A\u9396\u5B9A\u4E4B ai_candidate \u7269\u4EF6\uFF08\u7528\u65BC Contact/Via \u8755\u523B\u6316\u6D1E subtract \u6216\u5408\u4F75 union\uFF09",
    aiAllowed: true,
    required: ["ids", "op"],
    properties: {
      ids: { type: "array", description: "\u81F3\u5C11 2 \u500B\u5C01\u9589\u5F62\u72C0\u7BC0\u9EDE ID" },
      op: { type: "string", description: "\u5E03\u6797\u904B\u7B97\u985E\u578B" }
    }
  },
  {
    type: "node.convert_to_path",
    description: "\u5C07\u53C3\u6578\u5143\u4EF6\u8F49\u70BA\u81EA\u7531\u8DEF\u5F91\uFF08\u4FDD\u7559\u9084\u539F\u5FEB\u7167\uFF09",
    aiAllowed: false,
    required: ["id"],
    properties: { id: { type: "string", description: "\u7BC0\u9EDE ID" } }
  },
  {
    type: "trench.remove_film_region",
    description: "\u50C5\u7528\u65BC\u6E9D\u69FD\uFF08trench\uFF09\u5E95\u90E8\u53BB\u819C\u6216\u6062\u5FA9\u5E95\u819C\uFF08AI \u9650 ai_candidate \u6E9D\u69FD\uFF09\uFF1B\u4E00\u822C\u7D55\u7DE3\u5C64\u8755\u523B\u6316\u6D1E\u8ACB\u6539\u7528 node.boolean (subtract)",
    aiAllowed: true,
    required: ["id", "region"],
    properties: {
      id: { type: "string", description: "\u6E9D\u69FD\u7BC0\u9EDE ID" },
      region: { type: "string", description: "bottom | restore_bottom" }
    }
  },
  {
    type: "node.align",
    description: "\u5C0D\u9F4A\u8207\u7B49\u8DDD\u6392\u5217\u591A\u500B\u7BC0\u9EDE",
    aiAllowed: false,
    required: ["ids", "mode"],
    properties: {
      ids: { type: "array", description: "\u7BC0\u9EDE ID \u9663\u5217" },
      mode: { type: "string", description: "left | centerX | top | distributeH" }
    }
  },
  {
    type: "component.save",
    description: "\u5C07\u9078\u53D6\u7D50\u69CB\u8207\u5167\u90E8\u7D81\u5B9A\u5B58\u70BA\u500B\u4EBA\u5143\u4EF6",
    aiAllowed: false,
    required: ["name", "ids"],
    properties: {
      name: { type: "string", description: "\u5143\u4EF6\u540D\u7A31" },
      ids: { type: "array", description: "\u7BC0\u9EDE ID \u9663\u5217" }
    }
  },
  {
    type: "component.insert",
    description: "\u63D2\u5165\u500B\u4EBA\u5143\u4EF6\uFF08\u81EA\u52D5\u914D\u767C\u7368\u7ACB ID \u8207\u5167\u90E8\u5F15\u7528\uFF09",
    aiAllowed: false,
    required: ["componentId"],
    properties: {
      componentId: { type: "string", description: "\u5143\u4EF6 ID" },
      x: { type: "number", description: "\u843D\u9EDE X" },
      y: { type: "number", description: "\u843D\u9EDE Y" }
    }
  },
  {
    type: "spec.set",
    description: "AI \u53EA\u5141\u8A31\u70BA\u672A\u7D81\u5B9A\u7684\u6B04\u4F4D\u65B0\u589E\u9577\u5EA6\u898F\u683C\uFF08\u8207\u756B\u9762\u5C3A\u5BF8\u5206\u96E2\uFF09\uFF0C\u55AE\u4F4D\u652F\u63F4 nm\u3001um\u3001A\uFF08\u57C3\uFF0C10 \xC5 = 1 nm\uFF09",
    aiAllowed: true,
    required: ["nodeId", "paramKey", "spec"],
    properties: {
      nodeId: { type: "string", description: "\u76EE\u6A19\u7BC0\u9EDE ID" },
      paramKey: { type: "string", description: "\u53C3\u6578\u9375\uFF08\u5982 oxideThick, depth, thickness\uFF09" },
      spec: { type: "object", description: "{ nominal?, min?, max?, unit: nm|um|A }" }
    }
  },
  {
    type: "spec.create_shared",
    description: "\u5EFA\u7ACB\u6587\u4EF6\u5167\u5171\u7528\u898F\u683C\u8B8A\u6578\u4E26\u53EF\u540C\u6642\u7D81\u5B9A\u591A\u500B\u7BC0\u9EDE\u53C3\u6578",
    aiAllowed: false,
    required: ["name", "unit"],
    properties: {
      name: { type: "string", description: "\u5171\u7528\u898F\u683C\u540D\u7A31\uFF08\u5982 t_ox\uFF09" },
      nominal: { type: "number", description: "\u6A19\u7A31\u503C" },
      min: { type: "number", description: "\u4E0B\u9650" },
      max: { type: "number", description: "\u4E0A\u9650" },
      unit: { type: "string", description: "\u55AE\u4F4D (nm | um | deg | ratio)" },
      bindTargets: { type: "array", description: "[{ nodeId, paramKey }]" }
    }
  },
  {
    type: "spec.update_shared",
    description: "\u539F\u5B50\u66F4\u65B0\u5171\u7528\u898F\u683C\u8B8A\u6578\u8207\u6240\u6709\u5DF2\u7D81\u5B9A\u7BC0\u9EDE\uFF08\u4EFB\u4E00\u53D7\u9650\u5247\u4FDD\u7559\u539F\u503C\uFF09",
    aiAllowed: false,
    required: ["varId"],
    properties: {
      varId: { type: "string", description: "\u5171\u7528\u8B8A\u6578 ID" },
      nominal: { type: "number", description: "\u65B0\u6A19\u7A31\u503C" },
      min: { type: "number", description: "\u65B0\u4E0B\u9650" },
      max: { type: "number", description: "\u65B0\u4E0A\u9650" }
    }
  },
  {
    type: "spec.unbind_shared",
    description: "\u89E3\u9664\u6307\u5B9A\u7BC0\u9EDE\u53C3\u6578\u8207\u5171\u7528\u898F\u683C\u7684\u95DC\u806F\u4E26\u4FDD\u7559\u7576\u4E0B\u6709\u6548\u503C",
    aiAllowed: false,
    required: ["nodeId", "paramKey"],
    properties: {
      nodeId: { type: "string", description: "\u7BC0\u9EDE ID" },
      paramKey: { type: "string", description: "\u53C3\u6578\u9375" }
    }
  },
  {
    type: "artboard.sync_style",
    description: "AI \u50C5\u9650\u4F86\u6E90\u548C\u76EE\u6A19\u540C\u70BA\u76EE\u524D\u756B\u677F\uFF0C\u900F\u904E styleOverrides \u8A2D\u5B9A fontSize\u3001strokeWidth \u6216 showLegend",
    aiAllowed: true,
    required: ["sourceArtboardId", "targetArtboardIds"],
    properties: {
      sourceArtboardId: { type: "string", description: "\u4F86\u6E90\u756B\u677F ID" },
      targetArtboardIds: { type: "array", description: "\u76EE\u6A19\u756B\u677F ID \u9663\u5217" },
      syncAnnotations: { type: "boolean", description: "\u662F\u5426\u540C\u6B65\u53EF\u914D\u5C0D\u6A19\u8A3B\u4F4D\u7F6E" }
    }
  },
  {
    type: "module.insert",
    description: "AI \u50C5\u5141\u8A31\u6388\u6B0A\u7684\u56FA\u5B9A\u7248\u672C pinned",
    aiAllowed: true,
    required: ["moduleId", "moduleName", "versionNum", "mode", "nodes"],
    properties: {
      moduleId: { type: "string", description: "\u6A21\u7D44 ID" },
      versionNum: { type: "number", description: "\u56FA\u5B9A\u7248\u672C\u865F" },
      mode: { type: "string", description: "pinned | clone" },
      nodes: { type: "array", description: "\u6A21\u7D44\u7BC0\u9EDE\u5B9A\u7FA9" }
    }
  },
  {
    type: "dim.auto_generate",
    description: "\u4F9D\u78BA\u5B9A\u6027\u5E7E\u4F55\u7279\u5FB5\u8207\u5DF2\u77E5\u5DE5\u7A0B\u898F\u683C\u81EA\u52D5\u7522\u751F\u6A19\u7DDA\u5019\u9078\uFF08\u4E0D\u4EE5\u793A\u610F\u50CF\u7D20\u5145\u6578\u3001\u81EA\u52D5\u53BB\u91CD\u3001\u652F\u63F4\u9078\u53D6\u6216\u5168\u756B\u677F\uFF09",
    aiAllowed: true,
    required: [],
    properties: {
      artboardId: { type: "string", description: "\u76EE\u6A19\u756B\u677F ID\uFF08\u9078\u586B\uFF0C\u7701\u7565\u70BA\u76EE\u524D\u756B\u677F\uFF09" },
      targetIds: { type: "array", description: "\u9650\u5B9A\u7D50\u69CB\u7BC0\u9EDE ID \u9663\u5217\uFF08\u7701\u7565\u5247\u70BA\u76EE\u524D\u756B\u677F\u5168\u90E8\u53EF\u898B\u7D50\u69CB\uFF09" },
      candidateKeys: { type: "array", description: "\u50C5\u63A1\u7528\u6307\u5B9A\u7684 autoKey \u5019\u9078\u6E05\u55AE\uFF08\u9078\u586B\uFF09" },
      includeMissingSpec: { type: "boolean", description: "\u662F\u5426\u5305\u542B\u5C1A\u7121\u898F\u683C\u503C\u7684\u540D\u7A31\u6A19\u7DDA\u5019\u9078" }
    }
  },
  {
    type: "dim_group.create",
    description: "\u5EFA\u7ACB\u6A19\u7DDA\u5206\u5C64\u7FA4\u7D44\uFF08\u7368\u7ACB\u65BC\u5716\u5F62\u5716\u5C64\u8207\u88FD\u7A0B\u7AD9\u5E8F\uFF09",
    aiAllowed: true,
    required: ["name"],
    properties: {
      id: { type: "string", description: "\u81EA\u8A02\u7FA4\u7D44 ID\uFF08\u9078\u586B\uFF09" },
      name: { type: "string", description: "\u7FA4\u7D44\u540D\u7A31\uFF08\u5982 Trench Geometry / Oxide Thickness\uFF09" },
      color: { type: "string", description: "\u6A19\u7DDA\u7FA4\u7D44\u8B58\u5225\u8272\uFF08\u9078\u586B\uFF09" },
      visible: { type: "boolean", description: "\u521D\u59CB\u53EF\u898B\u6027\uFF08\u9810\u8A2D true\uFF09" }
    }
  },
  {
    type: "dim_group.update",
    description: "\u4FEE\u6539\u6A19\u7DDA\u5206\u5C64\u7FA4\u7D44\u540D\u7A31\u3001\u984F\u8272\u6216\u53EF\u898B\u6027",
    aiAllowed: false,
    required: ["id"],
    properties: {
      id: { type: "string", description: "\u6A19\u7DDA\u7FA4\u7D44 ID" },
      name: { type: "string", description: "\u65B0\u540D\u7A31" },
      visible: { type: "boolean", description: "\u662F\u5426\u986F\u793A" }
    }
  },
  {
    type: "dim_group.delete",
    description: "\u522A\u9664\u6A19\u7DDA\u5206\u5C64\u7FA4\u7D44\uFF08\u4E0D\u522A\u9664\u6A19\u7DDA\u672C\u9AD4\uFF0C\u53EF\u91CD\u65B0\u6307\u6D3E\u7FA4\u7D44\uFF09",
    aiAllowed: false,
    required: ["id"],
    properties: {
      id: { type: "string", description: "\u6A19\u7DDA\u7FA4\u7D44 ID" },
      reassignToGroupId: { type: "string", description: "\u6210\u54E1\u6539\u6D3E\u81F3\u76EE\u6A19\u7FA4\u7D44 ID\uFF08\u9078\u586B\uFF09" }
    }
  },
  {
    type: "dim_group.set_visibility",
    description: "\u6279\u6B21\u8A2D\u5B9A\u591A\u500B\u6A19\u7DDA\u7FA4\u7D44\u7684\u53EF\u898B\u6027\uFF08\u652F\u63F4\u7368\u986F\u8207\u6062\u5FA9\u539F\u7D44\u5408\uFF0C\u4E00\u6B21 Undo\uFF09",
    aiAllowed: false,
    required: ["visibility"],
    properties: {
      visibility: { type: "object", description: "Record<groupId, boolean>" }
    }
  },
  {
    type: "dim.assign_group",
    description: "\u5C07\u591A\u7B46\u5C3A\u5BF8\u6A19\u7DDA\u79FB\u52D5\u81F3\u6307\u5B9A\u6A19\u7DDA\u7FA4\u7D44",
    aiAllowed: false,
    required: ["ids", "dimGroupId"],
    properties: {
      ids: { type: "array", description: "DimensionNode ID \u9663\u5217" },
      dimGroupId: { type: "string", description: "\u76EE\u6A19\u7FA4\u7D44 ID \u6216 null\uFF08\u672A\u5206\u7D44\uFF09" }
    }
  },
  {
    type: "spec.add_measurement",
    description: "\u65B0\u589E\u88AB\u52D5\u5916\u90E8\u5BE6\u6E2C\u7D00\u9304\u81F3\u6307\u5B9A\u5DE5\u7A0B\u898F\u683C\uFF08\u6C38\u4E0D\u8986\u5BEB\u8A2D\u8A08\u898F\u683C\u503C\uFF09",
    aiAllowed: false,
    required: ["nodeId", "paramKey", "measurement"],
    properties: {
      nodeId: { type: "string", description: "\u7BC0\u9EDE ID" },
      paramKey: { type: "string", description: "\u898F\u683C\u53C3\u6578\u9375" },
      measurement: { type: "object", description: "{ value, unit, source, location?, calibrated? }" }
    }
  },
  {
    type: "spec.remove_measurement",
    description: "\u79FB\u9664\u6307\u5B9A\u7684\u5916\u90E8\u5BE6\u6E2C\u5C0D\u7167\u7D00\u9304",
    aiAllowed: false,
    required: ["nodeId", "paramKey", "measurementId"],
    properties: {
      nodeId: { type: "string", description: "\u7BC0\u9EDE ID" },
      paramKey: { type: "string", description: "\u898F\u683C\u53C3\u6578\u9375" },
      measurementId: { type: "string", description: "\u5BE6\u6E2C\u7D00\u9304 ID" }
    }
  },
  {
    type: "flow.init",
    description: "\u70BA\u6587\u4EF6\u5EFA\u7ACB\u88FD\u7A0B\u7AD9\u5E8F\u6642\u9593\u8EF8\uFF08\u53EF\u9078\u5F9E\u76EE\u524D\u756B\u677F\u5EFA\u7ACB\u521D\u59CB\u57FA\u6E96\u7AD9\uFF09",
    aiAllowed: false,
    required: ["name"],
    properties: {
      name: { type: "string", description: "\u6D41\u7A0B\u540D\u7A31" },
      seedFromCurrentArtboard: { type: "boolean", description: "\u662F\u5426\u4EE5\u76EE\u524D\u756B\u677F\u5EFA\u7ACB\u9996\u7AD9\u6AA2\u67E5\u9EDE" }
    }
  },
  {
    type: "flow.import_steps",
    description: "\u532F\u5165\u6709\u5E8F\u88FD\u7A0B\u7AD9\u8868\uFF08\u4EE5\u7A69\u5B9A\u8B58\u5225\u8207 sourceKey \u914D\u5C0D\uFF0C\u4FDD\u7559\u524D\u5C0E\u96F6\u8207\u91CD\u8907\u7AD9\u540D\uFF09",
    aiAllowed: false,
    required: ["rows"],
    properties: {
      rows: { type: "array", description: "\u6709\u5E8F\u7AD9\u9EDE\u6E05\u55AE" },
      defaultMode: { type: "string", description: "\u65B0\u7AD9\u9810\u8A2D\u72C0\u614B\uFF08\u9810\u8A2D pending\uFF0C\u4E0D\u53EF\u507D\u88DD\u5B8C\u6210\uFF09" }
    }
  },
  {
    type: "flow.step_set_commands",
    description: "\u70BA\u6307\u5B9A\u7AD9\u9EDE\u8207\u5207\u9762\u8A2D\u5B9A\u53EF\u91CD\u64AD\u5E7E\u4F55\u547D\u4EE4\uFF08AI \u5019\u9078\u9694\u96E2\u9A57\u8B49\uFF0C\u4E0D\u8986\u5BEB\u4EBA\u5DE5\u7AD9\u6216\u56FA\u5B9A\u57FA\u6E96\uFF09",
    aiAllowed: true,
    required: ["stepId", "commands"],
    properties: {
      stepId: { type: "string", description: "\u7A69\u5B9A\u7AD9\u9EDE\u8B58\u5225\u78BC" },
      sectionId: { type: "string", description: "\u5207\u9762\u8B58\u5225\u78BC\uFF08\u7701\u7565\u70BA\u76EE\u524D\u5207\u9762\uFF09" },
      commands: { type: "array", description: "SemanticCommand[]" }
    }
  },
  {
    type: "flow.variant_create",
    description: "\u5F9E\u56FA\u5B9A\u57FA\u6E96\u5EFA\u7ACB\u7368\u7ACB\u5BE6\u9A57\u65B9\u6848\uFF08\u4FEE\u6539\u5BE6\u9A57\u4E0D\u6C61\u67D3\u539F\u59CB\u7248\u672C\uFF09",
    aiAllowed: false,
    required: ["name"],
    properties: {
      name: { type: "string", description: "\u5BE6\u9A57\u65B9\u6848\u540D\u7A31\uFF08\u5982 Exp A\uFF09" },
      baseVariantId: { type: "string", description: "\u4F86\u6E90\u57FA\u6E96\u65B9\u6848 ID" }
    }
  },
  {
    type: "design_check.upsert",
    description: "\u5EFA\u7ACB\u6216\u66F4\u65B0\u8DE8 Layer / \u8DE8\u7AD9 / Final \u8A2D\u8A08\u898F\u683C\u6AA2\u67E5\u898F\u5247\uFF08AI \u7981\u6B62\u81EA\u52D5\u4FEE\u6539\u754C\u9650\uFF09",
    aiAllowed: false,
    required: ["rule"],
    properties: {
      rule: { type: "object", description: "DesignSpecRule \u5B9A\u7FA9" }
    }
  }
];

// src/features/profile/headless/cli.ts
function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}
function writeOut(payload) {
  process.stdout.write(JSON.stringify(payload));
}
function handleRequest(req) {
  if (req.action === "schema") {
    return {
      ok: true,
      schemaVersion: SPROFILE_SCHEMA_VERSION,
      commands: COMMAND_SCHEMAS
    };
  }
  if (req.action === "validate") {
    const res = validateDocument(req.document);
    return {
      ok: res.ok,
      errors: res.errors,
      warnings: res.warnings,
      document: res.document ?? null
    };
  }
  if (req.action === "evaluate_checks") {
    const valid = validateDocument(req.document);
    if (!valid.ok || !valid.document) {
      return { ok: false, error: { ok: false, code: "INVALID_COMMAND", reason: valid.errors.join("\uFF1B") || "\u7121\u6548\u7684\u6587\u4EF6" } };
    }
    const timeline = resolveFlowWithBus(valid.document);
    const designChecks = evaluateAllDesignChecks(valid.document, timeline);
    return {
      ok: true,
      designChecks,
      finalView: timeline?.finalView ?? null
    };
  }
  if (req.action === "compare") {
    const valid = validateDocument(req.document);
    if (!valid.ok || !valid.document) {
      return { ok: false, error: { ok: false, code: "INVALID_COMMAND", reason: valid.errors.join("\uFF1B") || "\u7121\u6548\u7684\u57FA\u6E96\u6587\u4EF6" } };
    }
    if (req.compareDocument !== void 0) {
      const validCmp = validateDocument(req.compareDocument);
      if (!validCmp.ok || !validCmp.document) {
        return { ok: false, error: { ok: false, code: "INVALID_COMMAND", reason: validCmp.errors.join("\uFF1B") || "\u7121\u6548\u7684\u6BD4\u8F03\u6587\u4EF6" } };
      }
      return {
        ok: true,
        comparison: compareDocuments(valid.document, validCmp.document, {
          sectionId: req.sectionId,
          baselineVariantId: req.baselineVariantId,
          compareVariantId: req.compareVariantId
        })
      };
    }
    if (req.stepId) {
      return {
        ok: true,
        comparison: compareStepBeforeAfter(valid.document, req.stepId, req.sectionId, req.compareVariantId ?? req.baselineVariantId)
      };
    }
    const flow = valid.document.processFlow;
    const bVar = req.baselineVariantId ?? flow?.variants[0]?.id ?? "";
    const cVar = req.compareVariantId ?? flow?.activeVariantId ?? flow?.variants[flow.variants.length - 1]?.id ?? "";
    return {
      ok: true,
      comparison: compareVariantsInDocument(valid.document, bVar, cVar, req.sectionId)
    };
  }
  if (req.action === "dispatch" || req.action === "compile") {
    const valid = validateDocument(req.document);
    if (!valid.ok || !valid.document) {
      return {
        ok: false,
        error: { ok: false, code: "INVALID_COMMAND", reason: valid.errors.join("\uFF1B") || "\u7121\u6548\u7684\u57FA\u6E96\u6587\u4EF6" }
      };
    }
    if (req.action === "compile") {
      try {
        return { ok: true, groups: compileAi(valid.document, req.artboardId ?? "", req.selection ?? [], req.operations, req.module) };
      } catch (error) {
        return { ok: false, error: { code: "INVALID_COMMAND", reason: error instanceof Error ? error.message : "\u7DE8\u8B6F\u5931\u6557" } };
      }
    }
    if (!Array.isArray(req.commands) || req.commands.length === 0) {
      return {
        ok: false,
        error: { ok: false, code: "INVALID_COMMAND", reason: "commands \u5FC5\u9808\u70BA\u975E\u7A7A\u9663\u5217" }
      };
    }
    const provenance = req.provenance ?? "ai_candidate";
    const hasChecks = Boolean((valid.document.designChecks?.length ?? 0) > 0 || valid.document.processFlow);
    const checksBefore = hasChecks ? evaluateAllDesignChecks(valid.document, resolveFlowWithBus(valid.document)) : null;
    const bus = new ProfileCommandBus(valid.document);
    const res = bus.dispatchBatch(req.commands, { provenance, seed: req.seed });
    if (!res.ok) {
      return { ok: false, error: res };
    }
    const nextDoc = bus.getDocument();
    const hasChecksAfter = Boolean((nextDoc.designChecks?.length ?? 0) > 0 || nextDoc.processFlow);
    const checksAfter = hasChecksAfter ? evaluateAllDesignChecks(nextDoc, resolveFlowWithBus(nextDoc)) : null;
    const checkDelta = checksBefore && checksAfter ? diffDesignChecks(checksBefore, checksAfter) : null;
    return {
      ok: true,
      result: res,
      document: nextDoc,
      designChecks: checksAfter,
      designCheckDelta: checkDelta,
      summary: {
        commandCount: req.commands.length,
        createdCount: res.createdIds?.length ?? 0,
        affectedCount: res.affectedIds?.length ?? 0,
        createdIds: res.createdIds ?? [],
        affectedIds: res.affectedIds ?? [],
        nodeCount: Object.keys(nextDoc.nodes).length,
        artboardCount: nextDoc.artboards.length,
        ngCount: checksAfter?.ngCount ?? 0
      }
    };
  }
  return {
    ok: false,
    error: { ok: false, code: "INVALID_COMMAND", reason: `\u4E0D\u652F\u63F4\u7684 action: ${String(req.action)}` }
  };
}
async function main() {
  try {
    const raw = await readStdin();
    const parsed = JSON.parse(raw || "{}");
    writeOut(handleRequest(parsed));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    writeOut({ ok: false, error: { ok: false, code: "INVALID_COMMAND", reason: `CLI \u89E3\u6790\u5931\u6557\uFF1A${msg}` } });
    process.exitCode = 1;
  }
}
void main();
