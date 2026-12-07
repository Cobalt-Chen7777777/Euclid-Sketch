/**
 * 在 3D 画布上点一下，判断点到的是哪条棱 / 哪个面，并算出参数。
 * 只用 three 的射线与模型本地坐标，不碰 DOM。
 */
import * as THREE from "three";

import type { SolidShape } from "../model/types";
import { modelVertices } from "./vertexLabels";
import { solidEdges, solidFaces, supportsSurface, surfaceParam } from "./spatial";

export type SpatialPick =
  | { kind: "edge"; edge: number; t: number }
  | { kind: "face"; face: number; u: number; v: number }
  | { kind: "surface"; angle: number; t: number };

const sub = (a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 => a.clone().sub(b);

/** 本地点到线段最近的参数（夹在 0…1）与距离 */
function closestOnSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): { t: number; dist: number } {
  const ab = sub(b, a);
  const len2 = ab.lengthSq();
  if (len2 < 1e-12) return { t: 0, dist: p.distanceTo(a) };
  const t = Math.min(1, Math.max(0, sub(p, a).dot(ab) / len2));
  return { t, dist: p.distanceTo(a.clone().add(ab.multiplyScalar(t))) };
}

/** 四边形面：解双线性参数 (u, v) */
function quadUV(target: THREE.Vector3, ring: THREE.Vector3[]): { u: number; v: number; err: number } | null {
  if (ring.length !== 4) return null;
  const [p0, p1, p2, p3] = ring as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  let u = 0.5;
  let v = 0.5;
  for (let i = 0; i < 10; i += 1) {
    const at = p0.clone()
      .add(p1.clone().sub(p0).multiplyScalar(u))
      .add(p3.clone().sub(p0).multiplyScalar(v))
      .add(p2.clone().sub(p1).sub(p3).add(p0).multiplyScalar(u * v));
    const err = at.clone().sub(target);
    if (err.length() < 1e-6) break;
    const du = p1.clone().sub(p0).add(p2.clone().sub(p1).sub(p3).add(p0).multiplyScalar(v));
    const dv = p3.clone().sub(p0).add(p2.clone().sub(p1).sub(p3).add(p0).multiplyScalar(u));
    const det = du.x * dv.y - du.y * dv.x;
    const det2 = du.y * dv.z - du.z * dv.y;
    const det3 = du.z * dv.x - du.x * dv.z;
    // 取最大的那个投影面来解 2×2（面可能是竖直的）
    const useXY = Math.abs(det) >= Math.abs(det2) && Math.abs(det) >= Math.abs(det3);
    if (useXY) {
      if (Math.abs(det) < 1e-12) break;
      u += (err.x * dv.y - err.y * dv.x) / det;
      v += (err.y * du.x - err.x * du.y) / det;
    } else if (Math.abs(det2) >= Math.abs(det3)) {
      if (Math.abs(det2) < 1e-12) break;
      u += (err.y * dv.z - err.z * dv.y) / det2;
      v += (err.z * du.y - err.y * du.z) / det2;
    } else {
      if (Math.abs(det3) < 1e-12) break;
      u += (err.z * dv.x - err.x * dv.z) / det3;
      v += (err.x * du.z - err.z * du.x) / det3;
    }
  }
  const at = p0.clone()
    .add(p1.clone().sub(p0).multiplyScalar(u))
    .add(p3.clone().sub(p0).multiplyScalar(v))
    .add(p2.clone().sub(p1).sub(p3).add(p0).multiplyScalar(u * v));
  return { u, v, err: at.distanceTo(target) };
}

/** 三角形面：重心参数 */
function triUV(target: THREE.Vector3, ring: THREE.Vector3[]): { u: number; v: number; err: number } | null {
  if (ring.length !== 3) return null;
  const [p0, p1, p2] = ring as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const e1 = sub(p1, p0);
  const e2 = sub(p2, p0);
  const d = sub(target, p0);
  const a = e1.dot(e1);
  const b = e1.dot(e2);
  const c = e2.dot(e2);
  const det = a * c - b * b;
  if (Math.abs(det) < 1e-12) return null;
  const u = (c * d.dot(e1) - b * d.dot(e2)) / det;
  const v = (a * d.dot(e2) - b * d.dot(e1)) / det;
  const at = p0.clone().add(e1.clone().multiplyScalar(u)).add(e2.clone().multiplyScalar(v));
  return { u, v, err: at.distanceTo(target) };
}

/**
 * 射线拾取：优先认棱（细线容差小），其次认面。
 * objects 是场景里的实体与棱线，用来换算世界坐标 → 模型本地坐标。
 */
export function pickSpatial(
  solid: SolidShape,
  camera: THREE.Camera,
  objects: { mesh: THREE.Object3D | null; line: THREE.Object3D | null },
  ndc: { x: number; y: number },
  radius: number,
): SpatialPick | null {
  const raycaster = new THREE.Raycaster();
  raycaster.params.Line = { threshold: Math.max(0.04, radius * 0.05) };
  raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);

  const verts = modelVertices(solid).map((v) => new THREE.Vector3(v[0], v[1], v[2]));
  const edges = solidEdges(solid);

  if (objects.line) {
    const hit = raycaster.intersectObject(objects.line, true)[0];
    if (hit) {
      const local = objects.line.worldToLocal(hit.point.clone());
      let bestEdge = -1;
      let bestT = 0;
      let bestDist = Infinity;
      for (let edge = 0; edge < edges.length; edge += 1) {
        const [i, j] = edges[edge]!;
        const a = verts[i];
        const b = verts[j];
        if (!a || !b) continue;
        const { t, dist } = closestOnSegment(local, a, b);
        if (dist < bestDist) { bestDist = dist; bestEdge = edge; bestT = t; }
      }
      if (bestEdge >= 0) return { kind: "edge", edge: bestEdge, t: bestT };
    }
  }

  if (objects.mesh) {
    const hit = raycaster.intersectObject(objects.mesh, true)[0];
    if (hit) {
      const local = objects.mesh.worldToLocal(hit.point.clone());
      const faces = solidFaces(solid);
      let bestFace = -1;
      let bestU = 0;
      let bestV = 0;
      let bestErr = Infinity;
      for (let face = 0; face < faces.length; face += 1) {
        const pts = faces[face]!.map((k) => verts[k]!);
        const solved = pts.length === 4 ? quadUV(local, pts) : triUV(local, pts);
        if (!solved) continue;
        const { u, v, err } = solved;
        if (err > 1e-4) continue;
        if (u < -1e-4 || u > 1 + 1e-4 || v < -1e-4 || v > 1 + 1e-4) continue;
        if (pts.length === 3 && u + v > 1 + 1e-4) continue;
        if (err < bestErr) { bestErr = err; bestFace = face; bestU = u; bestV = v; }
      }
      if (bestFace >= 0) return { kind: "face", face: bestFace, u: Math.min(1, Math.max(0, bestU)), v: Math.min(1, Math.max(0, bestV)) };
      // 曲面体没有平面面片：命中点直接换成方位角 + 母线位置
      if (supportsSurface(solid)) {
        const param = surfaceParam(solid, { x: local.x, y: local.y, z: local.z });
        if (param) return { kind: "surface", angle: param.angle, t: param.t };
      }
    }
  }
  return null;
}
