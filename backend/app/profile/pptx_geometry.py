"""Pure-Python geometry engine mirroring frontend/src/features/profile/geometry for native DrawingML export."""
from __future__ import annotations

import math
from typing import Any

Point = tuple[float, float]
Polygon = list[Point]


def _sample_quad(p0: Point, p1: Point, p2: Point, steps: int = 8) -> list[Point]:
    pts: list[Point] = []
    for i in range(1, steps + 1):
        t = i / steps
        mt = 1.0 - t
        pts.append((
            mt * mt * p0[0] + 2.0 * mt * t * p1[0] + t * t * p2[0],
            mt * mt * p0[1] + 2.0 * mt * t * p1[1] + t * t * p2[1],
        ))
    return pts


def _sample_cubic(p0: Point, p1: Point, p2: Point, p3: Point, steps: int = 12) -> list[Point]:
    pts: list[Point] = []
    for i in range(1, steps + 1):
        t = i / steps
        mt = 1.0 - t
        pts.append((
            mt ** 3 * p0[0] + 3.0 * mt ** 2 * t * p1[0] + 3.0 * mt * t ** 2 * p2[0] + t ** 3 * p3[0],
            mt ** 3 * p0[1] + 3.0 * mt ** 2 * t * p1[1] + 3.0 * mt * t ** 2 * p2[1] + t ** 3 * p3[1],
        ))
    return pts


def rect_polygon(x: float, y: float, w: float, h: float) -> Polygon:
    return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def rounded_rect_polygon(x: float, y: float, w: float, h: float, radius: float, segments: int = 6) -> Polygon:
    r = max(0.0, min(radius, w / 2.0, h / 2.0))
    if r <= 0.5:
        return rect_polygon(x, y, w, h)
    pts: Polygon = []
    corners = [
        (x + w - r, y + r, -math.pi / 2.0, 0.0),
        (x + w - r, y + h - r, 0.0, math.pi / 2.0),
        (x + r, y + h - r, math.pi / 2.0, math.pi),
        (x + r, y + r, math.pi, 1.5 * math.pi),
    ]
    for cx, cy, start, end in corners:
        for i in range(segments + 1):
            a = start + (end - start) * i / segments
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def build_trench_polygon(
    x: float,
    y: float,
    w: float,
    h: float,
    taper: float = 0.0,
    radius: float = 0.0,
    stepped: dict[str, Any] | None = None,
    arc_steps: int = 8,
) -> Polygon:
    """Mirror frontend buildTrenchPolygon with taper, rounded bottom corners, and stepped walls."""
    if w <= 0 or h <= 0 or taper * 2.0 >= w - 1.0:
        return []

    if stepped:
        depth_ratio = float(stepped.get("depthRatio", 0.0))
        inset = float(stepped.get("inset", 0.0))
        if inset > 0 and 0.1 < depth_ratio < 0.9:
            step_y = y + h * depth_ratio
            xl1 = x + taper * depth_ratio
            xr1 = x + w - taper * depth_ratio
            xl2 = xl1 + inset
            xr2 = xr1 - inset
            if xr2 - xl2 > 2.0:
                return [
                    (x, y),
                    (x + w, y),
                    (xr1, step_y),
                    (xr2, step_y),
                    (xr2, y + h),
                    (xl2, y + h),
                    (xl2, step_y),
                    (xl1, step_y),
                ]

    xl_top, xr_top = x, x + w
    xl_bot, xr_bot = x + taper, x + w - taper
    y_bot = y + h
    bot_w = xr_bot - xl_bot
    cr = max(0.0, min(radius, bot_w * 0.48, h * 0.45))

    if cr <= 0.5:
        return [(xl_top, y), (xr_top, y), (xr_bot, y_bot), (xl_bot, y_bot)]

    pts: Polygon = [(xl_top, y), (xr_top, y), (xr_bot, y_bot - cr)]
    pts.extend(_sample_quad((xr_bot, y_bot - cr), (xr_bot, y_bot), (xr_bot - cr, y_bot), arc_steps))
    pts.append((xl_bot + cr, y_bot))
    pts.extend(_sample_quad((xl_bot + cr, y_bot), (xl_bot, y_bot), (xl_bot, y_bot - cr), arc_steps))
    return pts


def _compute_stepped_parts(
    outer: Polygon, bounds: tuple[float, float, float, float], taper: float, radius: float,
    ox_t: float, stepped: dict[str, Any], bottom_etch: bool, split_poly: bool, fill_ratio: float,
) -> dict[str, Any]:
    x, y, w, h = bounds
    # Stepped trench: upper segment is wider, lower segment narrows by inset
    depth_ratio = float(stepped["depthRatio"])
    inset = float(stepped["inset"])
    step_y = y + h * depth_ratio
    xl1 = x + taper * depth_ratio
    xr1 = x + w - taper * depth_ratio
    xl2 = xl1 + inset
    xr2 = xr1 - inset
    inner_x = xl2 + min(ox_t, (xr2 - xl2) * 0.35) if ox_t > 0 else xl2
    inner_r = xr2 - min(ox_t, (xr2 - xl2) * 0.35) if ox_t > 0 else xr2
    # For stepped trench, upper gate sits in the upper wider cavity inside oxide
    eff_ox = min(ox_t, (xr1 - xl1) * 0.32)
    inner_y = y
    inner_h = max(8.0, h - (0.0 if bottom_etch else eff_ox))
    inner_box = (x + eff_ox, inner_y, max(8.0, w - 2.0 * eff_ox), inner_h)
    oxide_poly = outer if ox_t > 0 else []

    if split_poly and inner_h > 44.0:
        sep_h = max(6.0, eff_ox * 0.7)
        top_gap = max(0.0, inner_h * (1.0 - fill_ratio))
        upper_y = y + top_gap
        upper_h = max(10.0, step_y - sep_h - upper_y)
        upper_w = max(8.0, (xr1 - xl1) - 2.0 * eff_ox)
        upper_x = (x + w / 2.0) - upper_w / 2.0
        lower_x = xl2
        lower_w = max(8.0, xr2 - xl2)
        lower_h = max(10.0, (y + h - (0.0 if bottom_etch else eff_ox)) - step_y)
        lower_poly = build_trench_polygon(lower_x, step_y, lower_w, lower_h, taper=0.0, radius=max(0.0, radius - eff_ox * 0.6))
        return {
            "outer": outer,
            "oxide": oxide_poly,
            "fill": [],
            "split": {
                "upper_rect": (upper_x, upper_y, upper_w, upper_h),
                "sep_rect": (lower_x, step_y - sep_h, lower_w, sep_h),
                "lower_poly": lower_poly,
                "lower_box": (lower_x, step_y, lower_w, lower_h),
            },
            "inner_box": (lower_x, y, lower_w, inner_h),
            "bottom_etch": bottom_etch,
        }

    fill_poly = build_trench_polygon(
        inner_x,
        y + inner_h * (1.0 - fill_ratio),
        max(6.0, inner_r - inner_x),
        max(8.0, inner_h * fill_ratio),
        taper=0.0,
        radius=max(0.0, radius - ox_t * 0.6),
    )
    return {"outer": outer, "oxide": oxide_poly, "fill": fill_poly, "split": None, "inner_box": inner_box, "bottom_etch": bottom_etch}


def compute_trench_parts(node: dict[str, Any]) -> dict[str, Any]:
    """Compute outer cavity, conformal oxide film, and inner poly/splitPoly parts matching CanvasNodes.vue."""
    x = float(node["x"])
    y = float(node["y"])
    w = float(node["w"])
    h = float(node["h"])
    taper = float(node.get("taper", 0.0))
    radius = float(node.get("radius", 0.0))
    ox_t = max(0.0, float(node.get("oxideThick", 0.0)))
    bottom_etch = bool(node.get("bottomEtch", False))
    split_poly = bool(node.get("splitPoly", False))
    stepped = node.get("stepped") if isinstance(node.get("stepped"), dict) else None
    fill_ratio = max(0.05, min(1.0, float(node.get("fillHeightRatio", 0.92))))

    outer = build_trench_polygon(x, y, w, h, taper=taper, radius=radius, stepped=stepped)
    if not outer:
        return {"outer": [], "oxide": [], "fill": [], "split": None, "inner_box": (x, y, w, h)}

    # Inner cavity bounds after conformal oxide offset
    if stepped and float(stepped.get("inset", 0)) > 0 and 0.1 < float(stepped.get("depthRatio", 0)) < 0.9:
        return _compute_stepped_parts(
            outer, (x, y, w, h), taper, radius, ox_t, stepped, bottom_etch, split_poly, fill_ratio,
        )

    # Standard U/V/Split-Gate Trench
    max_ox = max(0.0, (w - 2.0 * taper) * 0.42)
    eff_ox = min(ox_t, max_ox)
    ix = x + eff_ox
    iw = max(6.0, w - 2.0 * eff_ox)
    iy = y
    ih = max(8.0, h - (0.0 if bottom_etch else eff_ox))
    inner_box = (ix, iy, iw, ih)
    inner_taper = min(taper * 0.85, iw * 0.35)
    inner_radius = max(0.0, radius - eff_ox * 0.6)

    oxide_poly = outer if eff_ox > 0 else []
    top_gap = max(0.0, ih * (1.0 - fill_ratio))

    if split_poly and ih > 44.0:
        split_y = iy + ih * 0.48
        sep_h = max(6.0, eff_ox * 0.7)
        upper_y = iy + top_gap
        upper_h = max(10.0, split_y - sep_h - upper_y)
        lower_h = max(10.0, iy + ih - split_y)
        # Taper slightly at split_y to fit inside conformal sidewall
        wall_inset_mid = inner_taper * 0.48
        ux = ix + wall_inset_mid * 0.5
        uw = max(8.0, iw - wall_inset_mid)
        lx = ix + wall_inset_mid * 0.7
        lw = max(8.0, iw - wall_inset_mid * 1.4)
        lower_poly = build_trench_polygon(
            lx,
            split_y,
            lw,
            lower_h,
            taper=min(taper * 0.4, lw * 0.25),
            radius=inner_radius,
        )
        return {
            "outer": outer,
            "oxide": oxide_poly,
            "fill": [],
            "split": {
                "upper_rect": (ux, upper_y, uw, upper_h),
                "sep_rect": (lx, split_y - sep_h, lw, sep_h),
                "lower_poly": lower_poly,
                "lower_box": (lx, split_y, lw, lower_h),
            },
            "inner_box": inner_box,
            "bottom_etch": bottom_etch,
        }

    fill_h = max(10.0, ih - top_gap)
    fill_poly = build_trench_polygon(
        ix,
        iy + top_gap,
        iw,
        fill_h,
        taper=inner_taper,
        radius=inner_radius,
    )
    return {"outer": outer, "oxide": oxide_poly, "fill": fill_poly, "split": None, "inner_box": inner_box, "bottom_etch": bottom_etch}


def build_branch_polygon(node: dict[str, Any]) -> Polygon:
    ox = float(node["originX"])
    oy = float(node["originY"])
    rad = math.radians(float(node.get("angleDeg", 45.0)))
    length = float(node.get("length", 80.0))
    ew = float(node.get("entryW", 20.0)) / 2.0
    tw = float(node.get("tipW", 12.0)) / 2.0
    tx = ox + math.cos(rad) * length
    ty = oy + math.sin(rad) * length
    nx, ny = -math.sin(rad), math.cos(rad)
    return [
        (ox + nx * ew, oy + ny * ew),
        (tx + nx * tw, ty + ny * tw),
        (tx - nx * tw, ty - ny * tw),
        (ox - nx * ew, oy - ny * ew),
    ]


def discretize_bezier_path(anchors: list[dict[str, Any]], closed: bool, steps: int = 12) -> list[Point]:
    """Mirror frontend discretizeBezierPath with cubic handles."""
    if not anchors:
        return []
    pts: list[Point] = [(float(anchors[0]["x"]), float(anchors[0]["y"]))]
    n = len(anchors)
    count = n if closed else n - 1
    for i in range(count):
        a = anchors[i]
        b = anchors[(i + 1) % n]
        p0 = (float(a["x"]), float(a["y"]))
        p3 = (float(b["x"]), float(b["y"]))
        out_h = a.get("outHandle")
        in_h = b.get("inHandle")
        if out_h or in_h:
            p1 = (float(out_h["x"]), float(out_h["y"])) if out_h else p0
            p2 = (float(in_h["x"]), float(in_h["y"])) if in_h else p3
            pts.extend(_sample_cubic(p0, p1, p2, p3, steps=steps))
        else:
            pts.append(p3)
    return pts


def build_break_line_points(node: dict[str, Any]) -> list[Point]:
    """Mirror frontend buildBreakLinePath for horizontal and vertical break lines."""
    x1, y1 = float(node["x1"]), float(node["y1"])
    x2, y2 = float(node["x2"]), float(node["y2"])
    mx, my = (x1 + x2) / 2.0, (y1 + y2) / 2.0
    amp = float(node.get("amplitude", 8.0)) or 8.0
    if node.get("orientation") == "vertical":
        return [(x1, y1), (mx, my - 14.0), (mx - amp, my - 5.0), (mx + amp, my + 5.0), (mx, my + 14.0), (x2, y2)]
    return [(x1, y1), (mx - 14.0, my), (mx - 5.0, my - amp), (mx + 5.0, my + amp), (mx + 14.0, my), (x2, y2)]


def clip_polygon_to_rect(poly: Polygon, rx: float, ry: float, rw: float, rh: float) -> Polygon:
    """Sutherland-Hodgman polygon clipping to axis-aligned rect [rx, rx+rw] x [ry, ry+rh]."""
    if len(poly) < 3:
        return []
    xmin, ymin, xmax, ymax = rx, ry, rx + rw, ry + rh

    def clip_edge(pts: Polygon, inside, intersect) -> Polygon:
        if not pts:
            return []
        out: Polygon = []
        s = pts[-1]
        s_in = inside(s)
        for e in pts:
            e_in = inside(e)
            if e_in:
                if not s_in:
                    out.append(intersect(s, e))
                out.append(e)
            elif s_in:
                out.append(intersect(s, e))
            s, s_in = e, e_in
        return out

    def lerp_x(a: Point, b: Point, x_edge: float) -> Point:
        dx = b[0] - a[0]
        t = (x_edge - a[0]) / dx if abs(dx) > 1e-9 else 0.0
        return (x_edge, a[1] + t * (b[1] - a[1]))

    def lerp_y(a: Point, b: Point, y_edge: float) -> Point:
        dy = b[1] - a[1]
        t = (y_edge - a[1]) / dy if abs(dy) > 1e-9 else 0.0
        return (a[0] + t * (b[0] - a[0]), y_edge)

    res = list(poly)
    res = clip_edge(res, lambda p: p[0] >= xmin, lambda a, b: lerp_x(a, b, xmin))
    res = clip_edge(res, lambda p: p[0] <= xmax, lambda a, b: lerp_x(a, b, xmax))
    res = clip_edge(res, lambda p: p[1] >= ymin, lambda a, b: lerp_y(a, b, ymin))
    res = clip_edge(res, lambda p: p[1] <= ymax, lambda a, b: lerp_y(a, b, ymax))
    return res if len(res) >= 3 else []


def clip_segment_to_rect(p0: Point, p1: Point, rx: float, ry: float, rw: float, rh: float) -> tuple[Point, Point] | None:
    """Liang-Barsky line segment clipping against [rx, rx+rw] x [ry, ry+rh]."""
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    t0, t1 = 0.0, 1.0
    for p, q in (
        (-dx, x0 - rx),
        (dx, rx + rw - x0),
        (-dy, y0 - ry),
        (dy, ry + rh - y0),
    ):
        if abs(p) < 1e-9:
            if q < 0:
                return None
        else:
            r = q / p
            if p < 0:
                if r > t1:
                    return None
                if r > t0:
                    t0 = r
            else:
                if r < t0:
                    return None
                if r < t1:
                    t1 = r
    return ((x0 + t0 * dx, y0 + t0 * dy), (x0 + t1 * dx, y0 + t1 * dy))


def clip_polyline_to_rect(pts: list[Point], rx: float, ry: float, rw: float, rh: float) -> list[list[Point]]:
    """Clip an open polyline to a rectangle, returning contiguous visible sub-polylines."""
    if len(pts) < 2:
        return []
    chains: list[list[Point]] = []
    cur: list[Point] = []
    for i in range(len(pts) - 1):
        seg = clip_segment_to_rect(pts[i], pts[i + 1], rx, ry, rw, rh)
        if seg is None:
            if len(cur) >= 2:
                chains.append(cur)
            cur = []
        else:
            a, b = seg
            if not cur:
                cur = [a, b]
            else:
                if math.hypot(cur[-1][0] - a[0], cur[-1][1] - a[1]) < 1e-3:
                    cur.append(b)
                else:
                    if len(cur) >= 2:
                        chains.append(cur)
                    cur = [a, b]
    if len(cur) >= 2:
        chains.append(cur)
    return chains
