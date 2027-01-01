"""Deterministic key-station commands for the SiC Double Trench example."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)


class Station(StrictInput):
    station: str = Field(min_length=1, max_length=40)
    operation: Literal["EPI", "Active Photo", "Gate Trench ET", "GOX", "Poly Dep", "Etch Back"]
    text: str = Field(min_length=1, max_length=200)
    sheet: str = Field(min_length=1, max_length=31)
    cells: str = Field(pattern=r"^[A-Z]{1,3}[1-9]\d{0,6}:[A-Z]{1,3}[1-9]\d{0,6}$")
    value: float | None = Field(default=None, gt=0, le=1e6)
    unit: Literal["nm", "um", "μm", "µm"] | None = None

    @model_validator(mode="after")
    def check_quantity(self):
        numeric = self.operation not in ("Active Photo", "Etch Back")
        if (self.value is not None) != numeric or (self.unit is not None) != numeric:
            raise ValueError("數值與單位需成對，曝光與回蝕僅接受原文")
        return self

    def description(self):
        return f"{self.station} {self.sheet}!{self.cells} {self.text}"


class Pin(StrictInput):
    id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    version: int = Field(ge=1, le=2**53 - 1)


class Flow(StrictInput):
    rows: list[Station] = Field(min_length=6, max_length=6)
    groups: list[Literal["epi", "poly", "gate", "reference"]] = Field(min_length=1, max_length=4)
    widthUm: float | None = Field(default=None, gt=0, le=1000)
    openingX: float | None = Field(default=None, ge=80, le=490)
    etchStop: str | None = Field(default=None, min_length=1, max_length=120)
    pin: Pin | None = None
    suppliedBy: Literal["operator", "agent"] = "agent"

    @model_validator(mode="after")
    def check_flow(self):
        if len({r.operation for r in self.rows}) != 6 or len({r.station for r in self.rows}) != 6:
            raise ValueError("需要六個不同站號及指定製程")
        if len(set(self.groups)) != len(self.groups):
            raise ValueError("請移除重複的候選群組")
        if "gate" in self.groups and (self.widthUm is None or self.openingX is None):
            raise ValueError("須先補槽寬和開口位置")
        if "reference" in self.groups and self.pin is None:
            raise ValueError("請指定模組及固定版本")
        return self


def _add(node, note):
    node.update(visible=True, locked=False, provenance={"source": "ai_candidate", "note": note})
    return {"type": "node.add", "node": node}


def _spec(node_id, key, row):
    return {"type": "spec.set", "nodeId": node_id, "paramKey": key,
            "spec": {"nominal": row.value, "unit": "nm" if row.unit == "nm" else "um"}}


def compile_flow(flow: Flow) -> list[dict]:
    """Each group is independent. Display sizes have no physical scale."""
    rows = {r.operation: r for r in flow.rows}
    commands = []
    for group, operation, mat, y, height in (
        ("epi", "EPI", "n_drift", 145, 245),
        ("poly", "Poly Dep", "poly_n", 74, 36),
    ):
        if group not in flow.groups:
            continue
        row = rows[operation]
        node_id = f"flow_{group}"
        commands.append(_add(dict(id=node_id, type="layer", name=operation, x=70, y=y,
                                  w=530, h=height, thin=False, mat=mat,
                                  label=f"{operation} {row.value:g} {row.unit}"),
                             f"表列 thickness · {row.description()} · 材料配色與畫布尺寸為示意"))
        commands.append(_spec(node_id, "thickness", row))
    if "gate" in flow.groups:
        depth, oxide = rows["Gate Trench ET"], rows["GOX"]
        mask, etch = rows["Active Photo"], rows["Etch Back"]
        origin = "人工確認" if flow.suppliedBy == "operator" else "外部建議待確認"
        note = (f"表列 depth · {depth.description()}；oxideThick · {oxide.description()}；"
                f"{mask.description()}；{etch.description()}；{origin} width {flow.widthUm} μm，"
                f"開口左緣 {flow.openingX} px，回蝕終點 {flow.etchStop or '待補'}；"
                "回蝕前示意，外形與材料配色為推測")
        commands.append(_add(dict(id="flow_gate", type="trench", name="Gate Trench · 回蝕前",
                                  x=flow.openingX, y=145, w=96, h=150, radius=8, taper=3,
                                  oxideThick=9, oxideMat="oxide", fillMat="poly_n", lowerFillMat="poly_p",
                                  bottomEtch=False, splitPoly=False, fillHeightRatio=1), note))
        commands.extend([_spec("flow_gate", "depth", depth), _spec("flow_gate", "oxideThick", oxide),
                         {"type": "spec.set", "nodeId": "flow_gate", "paramKey": "width",
                          "spec": {"nominal": flow.widthUm, "unit": "um"}}])
    return commands
