/**
 * 立体模型的几何：three.js 几何体在这里统一构建，
 * 渲染（SolidView）和截面计算（planeSection）共用同一份，避免两边尺寸对不上。
 */
import * as THREE from "three";

import type { SolidShape } from "../model/types";

export function buildGeometry(solid: SolidShape): THREE.BufferGeometry {
  const p = solid.params;
  switch (solid.kind) {
    case "cone":
      return new THREE.ConeGeometry(p.r ?? 2, p.h ?? 3, Math.round(p.seg ?? 32));
    case "cylinder":
      return new THREE.CylinderGeometry(p.r ?? 1.5, p.r ?? 1.5, p.h ?? 3, Math.round(p.seg ?? 32));
    case "sphere":
      return new THREE.SphereGeometry(p.r ?? 2, Math.round(p.seg ?? 32), Math.round((p.seg ?? 32) / 2));
    case "pyramid":
      return new THREE.ConeGeometry(p.r ?? 2, p.h ?? 3, Math.round(p.sides ?? 4), 1);
    case "torus":
      return new THREE.TorusGeometry(p.r ?? 2, p.tube ?? 0.6, 16, Math.round(p.seg ?? 32));
    case "cube":
      return new THREE.BoxGeometry(p.a ?? 2, p.a ?? 2, p.a ?? 2);
    case "box":
      return new THREE.BoxGeometry(p.w ?? 3, p.h ?? 2, p.d ?? 1.6);
    case "frustum":
      return new THREE.CylinderGeometry(p.rTop ?? 1, p.r ?? 2, p.h ?? 3, Math.round(p.seg ?? 32));
    case "prismFrustum":
      return new THREE.CylinderGeometry(p.rTop ?? 0.9, p.r ?? 2, p.h ?? 3, Math.round(p.sides ?? 4), 1);
    case "hemisphere":
      return new THREE.SphereGeometry(p.r ?? 2, Math.round(p.seg ?? 32), Math.round((p.seg ?? 32) / 2), 0, Math.PI * 2, 0, Math.PI / 2);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

/** 几何体转成一串三角形（每 9 个数一个三角，模型本地坐标） */
export function geometryTriangles(geo: THREE.BufferGeometry): number[] {
  const pos = geo.getAttribute("position");
  const index = geo.getIndex();
  const out: number[] = [];
  const push = (i: number) => {
    out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  };
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      push(index.getX(i));
      push(index.getX(i + 1));
      push(index.getX(i + 2));
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      push(i);
      push(i + 1);
      push(i + 2);
    }
  }
  return out;
}
