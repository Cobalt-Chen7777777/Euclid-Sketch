/**
 * 抽屉里的「构造」一节：点一个按钮进入构造模式，再到画布上依次点父图形。
 * 作出来的图形带 def，拖动父图形时会跟着重算。
 */
import { useState } from "react";

import type { ConstructKind, ConstructParams } from "../model/construct";

interface Props {
  onStart: (kind: ConstructKind, params?: ConstructParams) => void;
}

const BUTTONS: { kind: ConstructKind; label: string }[] = [
  { kind: "midpoint", label: "中点" },
  { kind: "perpBisector", label: "垂直平分线" },
  { kind: "foot", label: "垂足" },
  { kind: "perpendicular", label: "垂线" },
  { kind: "parallel", label: "平行线" },
  { kind: "intersection", label: "交点" },
  { kind: "circle3", label: "过三点的圆" },
  { kind: "angleBisector", label: "角平分线" },
  { kind: "incircle", label: "内切圆" },
  { kind: "compass", label: "圆规" },
  { kind: "tangentAt", label: "切线" },
];

export function ConstructSection({ onStart }: Props) {
  const [n, setN] = useState(3);
  const [index, setIndex] = useState(1);
  const [center, setCenter] = useState<NonNullable<ConstructParams["center"]>>("centroid");
  const [polyN, setPolyN] = useState(6);
  const [polyIndex, setPolyIndex] = useState(2);
  const centers: { value: NonNullable<ConstructParams["center"]>; label: string }[] = [
    { value: "centroid", label: "重心" },
    { value: "circumcenter", label: "外心" },
    { value: "incenter", label: "内心" },
    { value: "orthocenter", label: "垂心" },
  ];
  return (
    <section className="drawer-sec">
      <h3>构造</h3>
      <div className="chips">
        {BUTTONS.map((b) => (
          <button key={b.kind} type="button" className="chip" onClick={() => onStart(b.kind)}>{b.label}</button>
        ))}
      </div>
      <label className="construct-row">
        <span>三角形的心</span>
        <select
          className="set-select span2"
          value={center}
          aria-label="三角形的心"
          onChange={(e) => setCenter(e.target.value as typeof center)}
        >
          {centers.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <button type="button" className="chip" onClick={() => onStart("triangleCenter", { center })}>作</button>
      </label>
      <label className="construct-row">
        <span>正多边形顶点</span>
        <select className="set-select" value={polyN} aria-label="正几边形" onChange={(e) => setPolyN(Number(e.target.value))}>
          {[3, 4, 5, 6, 8, 10, 12].map((v) => <option key={v} value={v}>正 {v} 边形</option>)}
        </select>
        <select className="set-select" value={polyIndex} aria-label="取第几个顶点" onChange={(e) => setPolyIndex(Number(e.target.value))}>
          {Array.from({ length: Math.max(1, polyN - 1) }, (_, i) => i + 2).map((v) => <option key={v} value={v}>第 {v} 个</option>)}
        </select>
        <button type="button" className="chip" onClick={() => onStart("regularVertex", { n: polyN, index: polyIndex })}>作</button>
      </label>
      <label className="construct-row">
        <span>等分点</span>
        <select className="set-select" value={n} aria-label="分成几份" onChange={(e) => setN(Number(e.target.value))}>
          {[2, 3, 4, 5, 6, 8, 10].map((v) => <option key={v} value={v}>{v} 份</option>)}
        </select>
        <select className="set-select" value={index} aria-label="取第几个" onChange={(e) => setIndex(Number(e.target.value))}>
          {Array.from({ length: Math.max(1, n - 1) }, (_, i) => i + 1).map((v) => <option key={v} value={v}>第 {v} 个</option>)}
        </select>
        <button type="button" className="chip" onClick={() => onStart("divisionPoint", { n, index })}>作</button>
      </label>
      <p className="drawer-hint">
        点按钮后在画布上依次点父图形；点错了按工具条换回「选择」重新来。作完的图形会跟着父图形动。
      </p>
    </section>
  );
}
