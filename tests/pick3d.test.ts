import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";

import { pickSpatial } from "../src/solid/pick3d";
import { buildGeometry } from "../src/solid/geometry";
import type { SolidShape } from "../src/model/types";

const cube: SolidShape = { id: "c", type: "solid", kind: "cube", params: { a: 2 }, color: "#000" };

function scene() {
  const geo = buildGeometry(cube);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial());
  mesh.updateMatrixWorld(true);
  line.updateMatrixWorld(true);
  return { mesh, line };
}

const camera = (pos: [number, number, number], look: [number, number, number]) => {
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  cam.position.set(...pos);
  cam.lookAt(new THREE.Vector3(...look));
  cam.updateMatrixWorld(true);
  return cam;
};

test("正对模型点中心：认到朝向相机的那个面", () => {
  const objects = scene();
  const cam = camera([0, 0, 10], [0, 0, 0]);
  const pick = pickSpatial(cube, cam, objects, { x: 0, y: 0 }, 2);
  assert.ok(pick, "应该命中");
  assert.equal(pick!.kind, "face");
  if (pick!.kind === "face") {
    // 面 4 是 z = +1 那一面，正对相机
    assert.equal(pick.face, 4);
    assert.ok(Math.abs(pick.u - 0.5) < 0.05 && Math.abs(pick.v - 0.5) < 0.05);
  }
});

test("点在棱上时优先认棱", () => {
  const objects = scene();
  // 顶面后边（y = 1, z = -1）的中点正对着相机
  const cam = camera([0, 1, -10], [0, 1, -1]);
  const pick = pickSpatial(cube, cam, objects, { x: 0, y: 0 }, 2);
  assert.ok(pick);
  assert.equal(pick!.kind, "edge");
  if (pick!.kind === "edge") {
    assert.ok(Math.abs(pick.t - 0.5) < 0.02, String(pick.t));
  }
});

test("点到模型外时什么都不选", () => {
  const objects = scene();
  const cam = camera([0, 0, 10], [0, 0, 0]);
  assert.equal(pickSpatial(cube, cam, objects, { x: 5, y: 5 }, 2), null);
});

test("圆柱侧面一点：认成曲面上的点", () => {
  const cyl: SolidShape = { id: "y", type: "solid", kind: "cylinder", params: { r: 1.5, h: 3, seg: 32 }, color: "#000" };
  const geo = buildGeometry(cyl);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial());
  mesh.updateMatrixWorld(true);
  line.updateMatrixWorld(true);
  const cam = camera([0, 0, 10], [0, 0, 0]);
  const pick = pickSpatial(cyl, cam, { mesh, line }, { x: 0, y: 0 }, 1.5);
  assert.ok(pick);
  assert.equal(pick!.kind, "surface");
  if (pick!.kind === "surface") {
    assert.ok(Math.abs(pick.angle) < 0.05, String(pick.angle));
    assert.ok(Math.abs(pick.t - 0.5) < 0.02, String(pick.t));
  }
});
