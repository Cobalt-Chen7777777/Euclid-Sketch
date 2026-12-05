import assert from "node:assert/strict";
import test from "node:test";
import { createSessionStore } from "../../src/ai/store";

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test("保存后能读回，新会话排在最前", async () => {
  const store = createSessionStore({ storage: memory(), idb: null });
  await store.save({ id: "a", title: "第一", messages: [], createdAt: 1, updatedAt: 1 });
  await store.save({ id: "b", title: "第二", messages: [], createdAt: 2, updatedAt: 2 });
  assert.deepEqual((await store.list()).map((s) => s.id), ["b", "a"]);
});

test("同一 id 再保存是覆盖", async () => {
  const store = createSessionStore({ storage: memory(), idb: null });
  await store.save({ id: "a", title: "旧", messages: [], createdAt: 1, updatedAt: 1 });
  await store.save({ id: "a", title: "新", messages: [], createdAt: 1, updatedAt: 2 });
  const list = await store.list();
  assert.equal(list.length, 1);
  assert.equal(list[0]?.title, "新");
});

test("删除后读不到", async () => {
  const store = createSessionStore({ storage: memory(), idb: null });
  await store.save({ id: "a", title: "x", messages: [], createdAt: 1, updatedAt: 1 });
  await store.drop("a");
  assert.deepEqual(await store.list(), []);
});

test("存储损坏时回退为空列表且不抛错", async () => {
  const storage = memory();
  storage.setItem("mathsketch.ai.sessions.v1", "{不是 JSON");
  const store = createSessionStore({ storage, idb: null });
  assert.deepEqual(await store.list(), []);
});

test("写入失败时内容仍留在内存里", async () => {
  const storage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {},
  };
  const store = createSessionStore({ storage, idb: null });
  await store.save({ id: "a", title: "x", messages: [], createdAt: 1, updatedAt: 1 });
  assert.equal((await store.list()).length, 1);
});

test("消息里的图片数据不写入本机存储", async () => {
  const storage = memory();
  const store = createSessionStore({ storage, idb: null });
  await store.save({
    id: "a",
    title: "x",
    createdAt: 1,
    updatedAt: 1,
    messages: [
      { id: "m1", role: "user", content: "看图", images: ["data:image/jpeg;base64,AAAA"], createdAt: 1 },
    ],
  });
  assert.doesNotMatch(storage.getItem("mathsketch.ai.sessions.v1") ?? "", /base64/);
});

test("最多保留 30 个会话", async () => {
  const store = createSessionStore({ storage: memory(), idb: null });
  for (let i = 0; i < 35; i += 1) {
    await store.save({ id: `s${i}`, title: `t${i}`, messages: [], createdAt: i, updatedAt: i });
  }
  assert.equal((await store.list()).length, 30);
});

test("get 能按 id 取回单个会话", async () => {
  const store = createSessionStore({ storage: memory(), idb: null });
  await store.save({ id: "a", title: "标题", messages: [], createdAt: 1, updatedAt: 1 });
  assert.equal((await store.get("a"))?.title, "标题");
  assert.equal(await store.get("missing"), null);
});
