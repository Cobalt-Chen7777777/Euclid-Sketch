/**
 * 主帖 68960 从 0.4.0-beta.1 更新到 0.4.0-beta.3 的定点替换。
 * 每处都带原文锚点，只要有一处没命中就整体中止，不会写出半成品。
 */
const NEW_FEATURES = `**0.4.0-beta.3 新增**（相对 0.4.0-beta.1）：

- **构造作图**：抽屉「构造」共 14 种——中点、垂直平分线、垂足、垂线、平行线、交点（两圆两个交点可切换）、过三点的圆、三角形四心、等分点、角平分线、内切圆、圆规、切线、正多边形顶点。作出来的图形带构造关系，拖父图形就跟着重算，也可以直接拖着反推
- **关键点与吸附**：画圆顺手落圆心与半径标签，线段 / 矩形 / 多边形落端点与顶点，都能被构造引用；点工具能吸附到线段中点、三角形四心与垂足，画线时自动对齐平行与垂直
- **函数分析**：符号求导、定积分、零点与极值；长度、面积这些能认成 \`3π/4\`、\`√7/3\` 这类精确值；按焦点作椭圆 / 双曲线 / 抛物线
- **立体几何**：过三点截面（圆柱、圆锥、圆台、半球也能选点）、空间点（棱上 / 面上 / 表面 / 垂足）、画布直接点模型取点、空间距离与夹角、空间点字母可改名调字号
- **轨迹与填充**：线上点沿宿主滑动、选驱动点作轨迹、多个封闭图形挖空填充
- **变换**：轴对称、中心对称、旋转 90°、位似，像是活的
- **TikZ 导出**：一键复制 tikzpicture 代码贴进 LaTeX，区域填充也一起导出
- **往返**：导出的 PNG 里带草图数据，再导入能还原成可编辑图形；批注里也带可还原数据
- **界面**：抽屉按用途分组并收紧、计算器小屏适配与最近计算、顶点字母字号可调、删父图形可保留子图形

`;

const RECORD = `[details="Ver 0.4.0-beta.3 · 构造函数作图、智能吸附、变换、轨迹、TikZ 与空间作图（2026-12-07）"]
- 构造作图 14 种；两圆两个交点可切换分支；反推拖动可指定动哪个父点；设置里可开启「删父时保留子图形」。
- 画圆 / 线段 / 矩形 / 多边形自动落关键点；点工具吸附线段中点、三角形四心与垂足；画线自动对齐平行垂直。
- 变换：轴对称、中心对称、旋转 90°、位似，变换出来的像跟着源图形动。
- 轨迹：线上点沿宿主滑动，选驱动点作轨迹（按依赖缓存，不会每帧重算）；多图形挖空填充。
- 立体：过三点截面（含半球）、空间点四种（棱上 / 面上 / 表面 / 垂足）、画布取点、空间距离与夹角；空间点字母可改名、字号 10–20 可调。
- TikZ 导出（含区域填充）；精确值识别；导函数 / 定积分 / 零点与极值；按焦点作圆锥曲线。
- 界面：抽屉分组与紧凑排布、计算器小屏适配与最近计算、顶点字母字号可调、空间点字母删点不重排。
- 修复：锚定在图形上的字母会抢走点击，导致点不中图形本身。
[/details]

`;

const THANKS = `## 致谢

- **GeoSketch（Allen-Lofy）**：动态几何的构造式模型、构造脚本，以及把图形数据写进 PNG 实现往返的思路，参考了它的实现（https://github.com/Allen-Lofy/GeoSketch）
- **Lucide**（ISC 许可）：工具栏与设置页的图标
- **MathJax**（Apache-2.0）：公式排版；**three.js**（MIT）：立体模型；**React**（MIT）：界面
- 以及社区帖里每一位反馈问题、帮忙验证的老师与同学

`;

export const EDITS = [
  [
    "版本行",
    /> 当前版本：\*\*0\.4\.0-beta\.1\*\*（2026-12-06，测试版）\n/,
    "> 当前版本：**0.4.0-beta.3**（2026-12-07，测试版）\n",
  ],
  [
    "本版新增段",
    /\*\*0\.4\.0-beta\.1 新增\*\*（相对 0\.3\.0 正式版）：\n/,
    `${NEW_FEATURES}**0.4.0-beta.1 新增**（相对 0.3.0 正式版）：\n`,
  ],
  [
    "更新记录",
    /## 更新记录\n\n/,
    `## 更新记录\n\n${RECORD}`,
  ],
  [
    "下载链接",
    /主推版本（0\.4\.0-beta\.1）：\n\n- \[Euclid Sketch-0\.4\.0-beta\.1\.mntemplate\]\(https:\/\/github\.com\/Cobalt-Chen7777777\/Euclid-Sketch\/releases\/download\/v0\.4\.0-beta\.1\/Euclid\.Sketch-0\.4\.0-beta\.1\.mntemplate\)\n- \[Euclid Sketch-0\.4\.0-beta\.1\.mnaddon\]\(https:\/\/github\.com\/Cobalt-Chen7777777\/Euclid-Sketch\/releases\/download\/v0\.4\.0-beta\.1\/Euclid\.Sketch-0\.4\.0-beta\.1\.mnaddon\)\n/,
    `主推版本（0.4.0-beta.3）：\n\n- [Euclid Sketch-0.4.0-beta.3.mntemplate](https://github.com/Cobalt-Chen7777777/Euclid-Sketch/releases/download/v0.4.0-beta.3/Euclid.Sketch-0.4.0-beta.3-noai.mntemplate)\n- [Euclid Sketch-0.4.0-beta.3.mnaddon](https://github.com/Cobalt-Chen7777777/Euclid-Sketch/releases/download/v0.4.0-beta.3/Euclid.Sketch-0.4.0-beta.3-noai.mnaddon)\n`,
  ],
  [
    "致谢",
    /本项目 MIT 开源，源码与更新日志：https:\/\/github\.com\/Cobalt-Chen7777777\/Euclid-Sketch/,
    `${THANKS}本项目 MIT 开源，源码与更新日志：https://github.com/Cobalt-Chen7777777/Euclid-Sketch`,
  ],
];
