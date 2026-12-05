/** 图层与可见性：所有图形通用的可选标记 */
export interface LayerProps {
  /** 图层序号：0 起，越大越靠上 */
  layer?: number;
  /** 隐藏：不渲染、不参与命中与导出 */
  hidden?: boolean;
  /** 锁定：不可选中、拖动、擦除（图片的 locked 语义为「防误擦」，仍可选中以解锁） */
  locked?: boolean;
  /** 由 AI 讲题生成：只能整层隐藏、删除或撤销，不能单独认作用户图形 */
  ai?: boolean;
  /** 顶点字母已经补过（用户删掉的字母不会自己长回来） */
  labeled?: boolean;
}
