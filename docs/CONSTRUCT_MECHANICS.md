# Construct 机制说明：玩家能控制的一切（详细版）

写于 2026-12-10，逐项对照当时的代码整理：

- `src/play/Construct.tsx`、`src/play/playStore.ts`；
- `src/ui/Panel.tsx`、`src/ui/MaterialEditors.tsx`、`src/ui/AuraEditor.tsx`、`src/ui/GlitchFxEditor.tsx`、
  `src/ui/LeafPoseControls.tsx`、`src/ui/LeafPhotoControls.tsx`、`src/lab/LabPanel.tsx`（MaskControls）；
- `src/scene/patterns.ts`、`src/plant/leafPose.ts`、`src/plant/response.ts`、`src/plant/randomize.ts`。

只写**玩家在网页上能看到、能操作的东西**。表格里的控件名就是屏幕上显示的字样，很多是中英双语，见第 9 节第 1 条。

**表格怎么读：**

- "范围"是滑杆的最小值到最大值（步长）。
- "条件"是这个控件什么时候才出现。
- 单位：长度在屏幕上显示为 cm 或 mm，角度为 °，比例为 %。

---

## 目录

1. 总流程
2. Construct 页（我的花）
3. 编辑器的布局和通用操作
4. 造型（Plant Form）
   - 4.1 Structure 整体结构
   - 4.2 Stem 茎
   - 4.3 Leaves 叶
   - 4.4 Petals 花瓣
   - 4.5 Huaxin 花心
   - 4.6 Hualei 萼片与花蕾
   - 4.7 Fruit 果实（编辑器里没有入口）
   - 4.8 Build 构造方式（每个部位都有）
   - 4.9 随机 Mild / Medium / Wild
5. 风格（Styling）
   - 5.1 Recipes 配方和 Randomizer
   - 5.2 Color 颜色
   - 5.3 Material 材质（16 种）
   - 5.4 Mix 第二材质
   - 5.5 Motion 动态
6. 植物科、环境性格（Adjust）、Classification
7. 生长时间轴、命名、保存、离开
8. 这些设定在花园里怎么用
9. 发现的问题和缺口

---

## 1. 总流程

```
Title → Construct（一排我的花）
          ├─ Edit → 编辑器 → Save Your Preset → 回到 Construct
          └─ Garden → 花园（种植、画环境、画形体和藤蔓）
```

- 所有花都保存在这个浏览器的 localStorage 里。
- 第一次打开时，已经有站长设定的几株默认花（starters.json）；没有设定时，是菊科、兰科、百合科各一株。

---

## 2. Construct 页（我的花）

| 控件 | 作用 |
| --- | --- |
| 中间的 3D 花 | 拖动：只旋转、俯仰这一株，松手后带惯性；按住停一下再松手就没有惯性。单击：进入编辑。 |
| 两侧的花 | 单击：把它换到中间（缓入缓出地滑动）。 |
| ◀ / ▶ | 上一株 / 下一株，循环。 |
| 滚轮、触控板 | 一次滑动切换一株，方向不限。 |
| **✎ Edit (名字)** | 编辑中间这株。 |
| **+ New flower** | 弹出 17 个植物科（Pick a species）。选一个，就以那个科的预设新建一株，名字是"科名 + 序号"，并直接进入编辑器。 |
| **Delete** | 在页面里确认（"This can't be undone."）：Delete / Cancel。 |
| 计数 | "3 / 7"：当前是第几株、一共几株。 |
| 底部时间轴 | 拖动看这株花一生中任何一天的样子，最右边是长成的样子。鼠标移上去会显示阶段名：Seed、Germinating、Seedling、Leafy growth、Flowering、Fruiting、Declining、Dead。 |
| **Garden →** | 去花园，至少要有一株花。 |

---

## 3. 编辑器的布局和通用操作

```
┌ XYZ 小卡片 ┬ 数据小卡片 ┐   [Classification 抽屉]   Name your Flower   [← Back | Garden | Tips] ☰
│                                                                                        │
│ 左：Plant Form（造型）        中间：3D 的花（可旋转、缩放）          右：Styling（风格）   │
│   Parts / Structure / Advanced                                       Recipes / 部位风格   │
│   [Mild][Medium][Wild]                                                [Randomizer]        │
└──────────────────────────── Save Your Preset ─── 生长时间轴 ───────────────────────────┘
```

- **选部位**有两种方式：
  - 鼠标移到花上，对应的部位会发光，点一下选中；点空白处回到 Whole。
  - 在 **Parts** 里直接点：Whole · Leaves · Petals · Stem · Huaxin · Hualei。
- **选中的部位决定两边显示什么：**
  - 左边 Advanced 显示这个部位的造型参数；
  - 右边的风格作用在这个部位上；选 Whole 时，配方作用在所有部位上。
- **折叠：** Parts、Structure、Advanced 都可以点标题折叠或展开。
- **XYZ 小卡片：** 拖动来旋转视角；按住时会显示三根坐标轴。
- **Flat / Glass / Gloss：** 整个玩家网站的界面外观，每个页面都可以切换，保存在浏览器里。
- **Tips：** 让所有提示重新显示一次。

---

## 4. 造型（Plant Form）

### 4.1 Structure 整体结构

在左侧 Structure 里，六个按钮选一个：

| 按钮 | 含义 |
| --- | --- |
| Single | 单茎单花 |
| Branches | 分枝多花（分枝数量由 Stem 的 Branching 决定） |
| Spike | 穗状花序：一串花沿着茎排列 |
| Cluster | 聚集花序：一簇花 |
| None | 没有花（例如蕨类） |
| Tree | 树 |

| 控件 | 范围 | 条件 |
| --- | --- | --- |
| Flowers 花朵数量 | 3–30（步长 1） | 部位是 Whole，且结构是 Spike 或 Cluster |

### 4.2 Stem 茎（同时决定花托）

| 控件 | 范围 / 选项 | 说明 |
| --- | --- | --- |
| Shape 形状 | Straight 直线 / Curved 弯曲 / Spiral 螺旋 | |
| Bend 弯曲度 | 0–100% | 弯曲或螺旋的强度，选 Straight 时没有效果 |
| Length 长度 | 10–200 cm | |
| Thickness 粗细 | 3–80 mm | 茎底部的半径 |
| Lean 倾斜 | 0–60° | 茎偏离垂直的角度 |
| Direction 生长方向 | 0–360° | 往哪个方向倾斜 |
| Color 颜色 | 取色器 | |
| Branching 分枝数量 | 1–6 | 用于 Branches 结构 |

### 4.3 Leaves 叶

| 控件 | 范围 / 选项 | 说明 |
| --- | --- | --- |
| Shape 形状 | Heart 心形 / Oval 椭圆 / Slender 细长 / Serrated 锯齿 / Succulent 肉质厚叶 / Compound 羽状复叶 / Drawn 手绘 | 选 Drawn 时出现**画板**，可以自己画叶子的宽度轮廓 |
| Number 叶片数量 | 0–60 | 0 = 没有叶子 |
| Size 大小 | 4–30 cm | 叶子的长度 |
| Arrangement 排列 | Alternate 互生 / Opposite 对生 / Whorled 轮生 / Rosette 莲座 / Crown 顶生叶冠 | 莲座：全部长在茎的底部；叶冠：全部长在茎的顶端 |
| Angle 生长角度 | 15–90° | 叶子和茎之间的夹角 |
| Color 颜色 | 取色器 | |
| **Leaf Pose 叶片姿态** | 9 个预设：Flat 平展、Natural 自然、Arch 拱形、Droop 下垂、Hook 勾尖、Folded 对折、Twisted 扭转、Crescent 弯月、Wavy 波浪 | 选了预设后，还可以单独调下面 11 个滑杆 |
| · Arch 拱起 | −1 到 1 | |
| · Droop 下垂 | −1 到 1 | |
| · Tip curl 叶尖卷曲 | −1 到 1 | 正 = 向上勾，负 = 向下卷 |
| · Side bend 侧弯 | −1 到 1 | |
| · Fold 对折 | 0 到 1 | |
| · Twist 扭转 | −1 到 1 | |
| · Edge roll 卷边 | −1 到 1 | 正 = 向下卷，负 = 向上卷 |
| · Edge wave 波浪边 | 0 到 1 | |
| · Waves 波浪数 | 1 到 8（步长 0.5） | |
| · Uneven halves 两侧不同 | 0 到 1 | |
| · Each leaf different 每片差异 | 0 到 1 | |
| Eaten when dying 枯死时虫洞 | 0–100%（默认 70%） | 叶子衰老时被虫咬出洞和缺口的程度 |

### 4.4 Petals 花瓣

| 控件 | 范围 / 选项 | 条件 / 说明 |
| --- | --- | --- |
| Shape 形状 | Round 圆形 / Pointed 尖形 / Wavy 波浪形 / Drawn 手绘 | 选 Drawn 时出现画板 |
| Number 数量 | 0–24 | 0 = 没有花瓣（如禾草）；1 = 一片包住花心的佛焰苞 |
| Symmetry 对称 | Radial 辐射对称 / Bilateral 两侧对称（有唇瓣，像兰花） | 花瓣数大于 1 时才出现 |
| Layers 层数 | 1–4 | 1 = 单层，2 以上 = 重瓣 |
| Layering 层次 | Natural 自然 / Stacked 叠放 | 层数大于 1 时才出现 |
| Layer Gap 层间距 | −15 到 15 cm | 层数大于 1，且选了 Stacked；负值往下叠 |
| Size 大小 | 5–40 cm | 花瓣的长度 |
| Curvature 弯曲程度 | −100% 到 100% | 负 = 向下、向外卷；正 = 向上、向内卷 |
| Spread 张开角度 | 10–120° | 10° 几乎闭合，120° 下垂 |
| Color 颜色 | 取色器 | |

### 4.5 Huaxin 花心

| 控件 | 范围 / 选项 | 说明 |
| --- | --- | --- |
| Type 类型 | Disc 圆盘形 / Column 柱状 / Stamens 花蕊群 | |
| Size 直径 | 2–25 cm | |
| Height 突出程度 | 0–15 cm | 花心凸出来多高 |
| Density 密度 | 0–400 | 小花或雄蕊的数量 |
| Color 中心颜色 | 取色器 | |

### 4.6 Hualei 萼片与花蕾

| 控件 | 范围 / 选项 | 说明 |
| --- | --- | --- |
| Sepal Count 萼片数量 | 0–10 | 每朵花下面有几片萼片 |
| Sepal Shape 萼片形状 | Pointed 尖形 / Round 圆形 / Narrow 细长 / Drawn 手绘 | 选 Drawn 时出现画板 |
| Bud Shape 花蕾形状 | Round 圆形 / Oval 椭圆 / Pointed 尖形 / Drawn 手绘 | 选 Drawn 时出现画板（画的是花蕾从底到顶的粗细） |
| Bud Count 花蕾数量 | 0–8 | 植株上还没开的花蕾 |
| Color 颜色 | 取色器 | |

### 4.7 Fruit 果实（编辑器里没有入口）

参数在代码里都有，但 Construct 编辑器的 Parts 里没有 Fruit，所以玩家没法直接调。果实只能来自植物科的预设、Classification 或随机。参数如下：

- Number 0–20；
- Shape：Round 圆果 / Pepper 辣椒形 / Long 长条；
- Size 1–30 cm；
- Width 40–250%；
- Curve 0–100%；
- Hang 0–100%；
- Color；
- Husk 宿萼 0–100%：0 = 没有；小于 30% = 果蒂；小于 98% = 半开的灯笼；接近 100% = 闭合的灯笼；
- Husk Color。

### 4.8 Build 构造方式（每个部位都有）

每个部位都可以选三种构造方式之一：

| 控件 | 选项 / 范围 | 条件 / 说明 |
| --- | --- | --- |
| Build 构成 | **Smooth 平滑** / **Pieces 拼块** / **Fused 融合** | Smooth：普通的连续表面；Pieces：用几何小块拼出这个部位；Fused：小块融成一体的软形状 |
| Preset 预设 | Abstract 抽象 / Blocks 积木 / Cubes 立方体 | 不是 Smooth 时出现；一键套用一组参数 |
| Fuse 融合范围 | Each Petal 每片 / Whole Flower 整朵花 | 只在花瓣、且选 Fused 时出现 |
| Stalk Length 花梗长度 | 0–30 cm | 选了 Whole Flower 时出现：从花心到每片花瓣的梗 |
| Stalk Width 花梗粗细 | 2–40 mm | 同上 |
| Primitive 几何体 | Cube 方块 / Sphere 球 / Gem 多面体 / Cone 圆锥 / Torus 圆环 / Capsule 胶囊 | 只在 Pieces 时出现 |
| Count 数量 | 1–120 | 不是 Whole Flower 时出现；沿部位排几块，1 = 一整块 |
| Size 大小 | 30–160% | 小块相对于自己位置的大小；小于 100% 会留缝隙，大于 100% 会重叠 |
| Variation 大小变化 | 0–100% | 随机的大小差别 |
| Tilt 倾斜 | 0–100% | 随机偏离表面的角度 |
| Width 宽度 | 10–200% | 小块的宽度相对于长度 |
| Thickness 厚度 | 5–200% | 小块的厚度相对于长度 |
| Align 排列 | Follow 顺着走势 / Grid 网格 | 只在 Pieces 且数量大于 1 时出现 |
| Blend 融合度 | 0–100% | 只在 Fused 时出现：0 = 接缝分明，100% = 完全化开 |
| Detail 精度 | 32–96 | 只在 Fused 时出现：网格精度 |

### 4.9 随机 Mild / Medium / Wild

在左侧面板底部：

| 按钮 | 效果 |
| --- | --- |
| Mild | 在同一个植物科里随机，还是同一种花的样子 |
| Medium | 往另一种样子变化一部分 |
| Wild | 什么都可能变，包括结构 |

三种都会**保留当前的颜色**（以及手绘的轮廓），只改形状和构造；有时还会改变花开的习性。

---

## 5. 风格（Styling）

### 5.1 Recipes 配方和 Randomizer

- **配方图块**：内置的起始配方，加上站长在 Lab 里保存的配方。
- 点一个图块，就把这个配方的 **Color、Material、Mix 和 Motion** 套到当前部位上；部位是 Whole 时套到所有部位上。
- **Randomizer**（右侧底部）：随机套用一个配方。
- 选中具体部位后，配方下面会出现这个部位的详细风格，依次是 5.2 到 5.5 节的四组。

### 5.2 Color 颜色

| 控件 | 选项 / 范围 | 条件 / 说明 |
| --- | --- | --- |
| Color By 颜色依据 | Part 部件色 / Along 沿长度 / Up 上下 / Facing 朝向 / Noise 噪声 / Piece 每块 / Image 图片 / Spectrum 光谱 | 颜色按什么来分布 |
| Ramp 色带 | 2–5 个颜色，可以加减 | 从起点到终点的渐变 |
| Repeat 重复 | 1–6 | 色带来回重复几次，形成条纹或等高环（在 "More" 折叠区里） |
| Spread 每块渐变 | 0–100% | 只在 Piece 时出现：0 = 每块一个纯色，1 = 每块都有完整的渐变 |
| Follow 依据 | Across shape 按形状 / Facing 按朝向 | 只在 Spectrum 时出现 |
| Image 图片 | 上传一张图 | 只在 Image 时出现；图片会缩到 128 px 以内 |
| Pixels 像素 | 4–128 | 同上：越少越像马赛克 |
| Mapping 贴法 | Wrap 包裹 / Project 三向投影 | 同上 |

选 Piece 但构造方式是 Smooth 时没有效果。代码里有一句提示，但玩家网站隐藏了所有提示（见第 9 节）。

### 5.3 Material 材质（16 种）

先在 **Style 风格** 里选一种：

Natural 自然、Pearl 珍珠、Dream 梦境、Glitch 故障、Hydra 故障纹理、Frost 磨砂梦幻、Heat 热感、Aura 光晕、Halftone 网点、Dither 抖动、Paint 绘画、Ink 水墨、Toon 木刻卡通、Pixel 像素、PS1、Airbrush 喷枪。

每种材质会出现自己的一组参数。

#### Natural 自然，以及所有"画风"材质的底层

Halftone、Dither、Paint、Ink、Toon、Pixel、PS1、Airbrush 这些"画风"材质下面也有这一组，标题显示为 "Natural shading underneath"。

**Surface 质感**

| 控件 | 范围 | 条件 |
| --- | --- | --- |
| Roughness 粗糙度 | 0–1 | |
| Metal 金属 | 0–1 | 粗糙度低 = 镜面 |
| Glass 玻璃 | 0–1 | |
| IOR 折射率 | 1–2.33 | Glass 大于 0 时出现 |
| Dispersion 色散 | 0–1 | Glass 大于 0 时出现 |
| Wear 自然痕迹 | 0–1 | 只在 Natural、没有图案、Metal 和 Glass 都为 0 时出现 |
| Translucency 透光 | 0–1 | 光从背后照来时才看得出 |
| Iridescence 虹彩 | 0–1 | |
| Sheen 绒面 | 0–1 | |
| Sheen Color 绒面颜色 | 取色器 | Sheen 大于 0 时出现 |
| Petal Look 花瓣质感 | 0–1 | 只在花瓣上出现 |

**Pattern 图案**（只有 Natural 有）：从 **55 种**图案里选一种，也可以选 None。分组如下：

| 分组 | 图案 |
| --- | --- |
| Basic 基础 | Noise 噪声、Cells 细胞、Spots 斑点、Perlin Noise 柔噪声、Static Noise 雪花屏 |
| Animal 动物 | Scales 鳞片、Dalmatian 斑点狗、Tiger Fur 虎纹、Zebra Lines 斑马纹 |
| Stone & Material 材质 | Cracks 龟裂、Marble 大理石、Wood 木纹、Concrete 混凝土、Cork 软木、Crumpled Fabric 皱布、Fordite 层叠彩、Karst Rock 喀斯特岩、Processed Wood 板材、Roman Paving 石板路、Rough Clay 粗陶、Rust 锈、Satin 缎面、Hammered 锤纹 |
| Nature 自然 | Brain 脑纹、Camouflage 迷彩、Clouds 云、Isolayers 等高层、Isolines 等高线、Protozoa 原生虫、Reticular Veins 网状脉、Runny Eggs 荷包蛋、Turbulent Smoke 烟、Water Drops 水珠、Watermelon 西瓜纹、Waves 波浪 |
| Geometric 几何 | Bricks 砖墙、Circle Decor 圆环饰、Circles 同心圆、Entangled 缠绕、Grid 网格、Halftone 网点、Polka Dots 波点、Voronoi Cells 色块 |
| Light 光 | Caustics 水光、Neon Lights 霓虹、Stars 星点、Gas Giant 气态行星带、Photosphere 太阳米粒 |
| Surface 沿表面 | Stripes 纵条纹、Bands 横带、Dots 波点、Triangles 三角格、Ikat Zigzag 伊卡特锯齿、Checker 棋盘 |

选了图案以后：

- Scale 密度（1–40）；
- Color 图案颜色；
- Amount 强度（0–1）；
- Map 贴法：Solid 3D 实体 / Surface 沿表面（"沿表面"那一组图案没有这个选项）；
- Sharp 锐利、Bleed 扎染渗边、Bump 凹凸、Holes 镂空、Depth 体积深度、Fade 褪色、Glow 发光、Flow 流动，都是 0–1；
- 部分图案还有自己的专属参数。

**Leaf 叶片质感 · Photo 照片**（折叠区，只在叶子、花瓣、萼片上出现）

| 控件 | 范围 / 选项 |
| --- | --- |
| Veins 叶脉 | 0–1 |
| Vein Pairs 侧脉对数 | 3–14（Veins 大于 0 时出现） |
| Gloss 正面蜡质光泽 | 0–1 |
| Pale Back 背面浅色哑光 | 0–1 |
| Thickness 厚度 | 0–1（越厚越挡光） |
| Variation 每片色差 | 0–1 |
| Photo 照片 | 上传一张真实叶子的照片，再调 Background Cut 去背景、Veins 叶脉颜色（Lighter 浅 / Darker 深）、Relief 凹凸、Displacement 置换 |

**Input 输入 · texture 纹理**（折叠区）：用一个纹理去驱动材质。

| 控件 | 范围 / 选项 | 条件 |
| --- | --- | --- |
| Texture 纹理 | None、Along 沿长度、Up 上下，或 55 种图案之一 | |
| Scale 密度 | 1–40 | 选的是图案时 |
| Use as 用作 | Color 颜色 / Lines 等高线 / Glow 发光 | |
| Amount 强度 | 0–1 | |
| Lines 线数 | 2–30 | 选 Lines 时 |
| Line Color 线色 | 取色器 | 选 Lines 时 |
| Invert 反转 | Normal / Invert | |
| Map 贴法 | Solid 3D 实体 / Surface 沿表面 | 选的是立体图案时 |
| Flow 流动 | 0–1 | 选的是图案时 |
| Tone 明暗 | | 选 Heat 时，明暗决定热度；选画风材质时，明暗决定明暗层次 |

#### Pearl 珍珠

| 控件 | 范围 / 选项 |
| --- | --- |
| Highlight 高光、Glow 光晕/边缘、Body 主体、Shadow 暗部 | 四个取色器 |
| Highlight Size 高光大小 | 0.05–0.7 |
| Softness 柔和度 | 0–1 |
| Rim 边缘光 | 0–1 |
| Light Angle 光源方向 | 0–360° |
| Part Colors 部件颜色 | Off 纯珍珠色 / On 叠加部件自己的颜色 |

#### Dream 梦境

| 控件 | 范围 | 条件 |
| --- | --- | --- |
| Fringe 色散 | 0–1 | |
| Flow 流动 | 0–1 | |
| Edge Fade 边缘淡出 | 0–1 | |
| Halo 光晕大小 | 0–0.6 | 茎以外的部位 |
| Halo Color 光晕颜色 | 取色器 | Halo 大于 0 时出现 |
| Halo Opacity 光晕强度 | 0–1 | Halo 大于 0 时出现 |

#### Glitch 故障

| 控件 | 范围 |
| --- | --- |
| Levels 灰阶层数 | 2–6 |
| Stripes 竖条纹 | 0–1 |
| Accents 强调色量 | 0–1 |
| Colors & more（折叠区） | Dark 暗灰、Mid 中灰、Light 亮色、Accent 1、Accent 2 五个取色器；Stripe Width 条纹宽度 2–12 px；Block Height 色块高度 0–1；Grain 颗粒 0–1 |

#### Hydra 故障纹理

- Source 来源：Noise 噪声 / Bands 条纹 / Cells 细胞；
- Invert 反相：Off / On；
- Stripe color 线色；
- 其他强度、尺度、流动类参数。

#### Frost 磨砂梦幻

| 控件 | 范围 / 选项 | 条件 |
| --- | --- | --- |
| Grain 颗粒 | 0–1 | |
| Grain Size 颗粒大小 | 1–4 px | |
| Edge Glow 边缘化开 | 0–1 | |
| Edge Color 边缘颜色 | 取色器 | Edge Glow 大于 0 |
| See-through Edge 边缘透明 | 0–1 | |
| Flow 流动 | 0–1 | |
| Second Layer 第二层 | None 无 / Flecks 碎点 / Stripes 斜条纹 | |
| Layer Color、Amount | 取色器、0–1 | 有第二层时 |
| Size 大小（碎点）/ Count 条数（条纹） | 1–30 | 有第二层时 |
| Density 密度 / Width 宽度 | 0–1 | 有第二层时 |
| Lean 倾斜 | −1 到 1 | 只在条纹时 |
| From 起点 / To 终点 | 0–1 | 有第二层时：沿部位从哪里到哪里 |
| Fade 渐隐 | 0–0.5 | 有第二层时 |

#### Heat 热感

| 控件 | 范围 / 选项 | 条件 |
| --- | --- | --- |
| Palette 色板 | Solarize 曝光 / Thermal 热像 / Solar 日光 / Acid 酸性 | |
| Bands 色带 | 0.5–6 | |
| Shift 偏移 | 0–1 | |
| Rings 细环 | 0–1 | |
| Light 光照 | 0–1 | 0 = 热度看朝向（轮廓一圈光晕），1 = 热度看直射光 |
| Warp 液化 | 0–1 | |
| Scale 尺度 | 0.5–8 | |
| Ripple 波纹 | 0–1 | |
| Core 过曝 | 0.3–1.2 | 1.2 = 关闭 |
| Core Color 过曝色 | 取色器 | Core 小于 1.2 时 |
| Grain 颗粒 | 0–0.25 | |
| Cycle 色环流动 | 0–1 | |

#### Aura 光晕

Glow、Strength 亮度、Light 光照、Background 背景、Patch、Amount 色块多少、Dark strokes 暗笔触、Levels 色阶、Scale 尺度、Melt 融化、Opacity 不透明、Flow 流动、Grain 颗粒。

#### 画风材质：Halftone / Dither / Paint / Ink / Toon / Pixel / PS1 / Airbrush

每种都有下面这些控件：

| 控件 | 范围 / 选项 | 出现在 |
| --- | --- | --- |
| Dot Size 网点大小 / Cell 颗粒大小 / Pixel Size 像素大小 | 2–24 px | Halftone / Dither / Pixel |
| Levels 色阶 | 2–16 | 除 Halftone、PS1、Airbrush 以外 |
| Bands 色块层数 | 2–4 | Toon（代替 Levels） |
| Outline 描边 | 0–1 | Ink、Toon |
| Paper 纸色（Toon 是 Highlight 高光） | 取色器 | Halftone、Dither、Paint、Ink、Toon |
| Ink 墨色 | 取色器 | Halftone、Dither、Ink、Toon |
| Airbrush 专属 | Dark 暗部、Light 亮部、Metal 金属 0–1、Glow 边缘发光 0–1、Lines 描边条数 0–4，以及每条线的颜色；有线时还有 Line width 线宽、Gap 间距 | Airbrush |

### 5.4 Mix 第二材质

| 控件 | 范围 / 选项 | 条件 |
| --- | --- | --- |
| Mix 融合 | Off / On | |
| Mask 遮罩（材质 B 出现在哪里） | 图案选择，和 5.3 节是同一组图案，另加几种额外的遮罩 | On 时 |
| Scale 密度 | | On 时 |
| Balance A↔B 比例 | | On 时 |
| Blend 融合方式 | Cut 切分 / Mix 渐变 / Add 叠光 / Multiply 正片叠底 | On 时 |
| Softness 柔和 | | On 时 |
| Map 贴法 | Solid 3D 实体 / Surface 沿表面 | On 时 |
| Invert 反转 | A outside 正常 / Swap areas 反转 | On 时 |
| Flow 流动 | | On 时 |
| **Edit in Lab →** | 跳到 Lab 去编辑材质 B，再送回来 | 材质 B 的风格和颜色在 Construct 里**不能直接改** |

### 5.5 Motion 动态（每个部位一种）

| 控件 | 范围 / 选项 | 条件 |
| --- | --- | --- |
| Motion 动态 | None 静止 / Sway 摇摆 / Pulse 呼吸 / Glitch 故障 / Pattern 图案流动 | |
| Amount 强度 | 0–1 | 不是 None 时 |
| Glitch Bands 撕裂条高度 | 0–1 | 只在 Glitch 时 |
| Speed 速度 | 0–1 | 不是 None 时 |

茎选 Sway 时，整株会跟着茎一起摆动，各部位不会脱开。

---

## 6. 植物科、环境性格（Adjust）、Classification

### 数据小卡片（左上角，第二个）

- **植物科**：这株花最像哪一科，例如 Asteraceae。鼠标移上去会显示相似度百分比。
- **环境性格**：最多三个词，没有明显特点时显示 Easygoing。

| 词 | 含义 | 默认从哪里推出来 |
| --- | --- | --- |
| Sun-loving / Shade-loving | 阳光越多越茂盛 / 全日照下反而没那么茂盛 | 植物科分类给出的阳光需求，再按叶面积、茎粗、多肉等微调 |
| Thirsty / Drought-hardy | 水分对它影响大 / 缺水时变化小 | 同上，按水分需求 |
| Flexible / Sturdy | 被风吹得弯 / 几乎不动 | 茎的长度 ÷ 粗细，树更硬 |
| Sun-tracking | 茎和花朝太阳转得多 | 花瓣张开的角度和大小 |

### Adjust

点 **Adjust** 展开下面这些：

| 控件 | 范围 | 两端的词 |
| --- | --- | --- |
| Sun | −0.6 到 1.6 | Shade-loving ↔ Sun-loving |
| Water | 0.4 到 1.6 | Drought-hardy ↔ Thirsty |
| Wind bend | 0.3 到 1.8 | Sturdy ↔ Flexible |
| Sun tracking | 0.2 到 1.6 | Little ↔ Strong |
| **Auto** | | 清除所有手动设定 |

- 每个滑杆的标签会显示当前对应的词，例如 "Water: Drought-hardy"。
- 拉过的滑杆会标上 "· set"，**只保存改过的那几项**，其余继续跟着造型自动变化。
- 这些性格只改变植物在花园里**被环境塑造的程度**，不会让植物死掉。

### Classification 抽屉（顶部）

- 一排 17 个植物科的缩略图，可以横向滚动（滚轮也可以）。
- 鼠标移上去会显示名字，缩略图会慢慢转动。
- 点一个：当前的花整个换成那个科的预设，只保留生长时间的设定。

---

## 7. 生长时间轴、命名、保存、离开

| 控件 | 作用 |
| --- | --- |
| 底部时间轴 | 拖动看一生中任何一天（步长半天），最右边是长成的样子。显示 "百分比 · 总天数"，鼠标移上去显示阶段名。**一生的长度由造型自动决定**，例如树的一生更长。 |
| Name your Flower | 名字；留空就沿用原来的名字。 |
| **Save Your Preset** | 保存并回到 Construct。保存时会自动关掉时间轴预览，并把死亡方式定为"飘散"（玩家不能选择植物怎么死）。 |
| ← Back / Garden | 在页面里询问：Save（保存后离开）/ Don't save / Cancel。 |
| ☰ 菜单 | 其他导航。 |

---

## 8. 这些设定在花园里怎么用

| Construct 里定的 | 在花园里 |
| --- | --- |
| 整株造型、构造方式、风格、动态 | Plant 笔刷种下的每一株都是这个样子；同一种花批量绘制，所以可以种很多 |
| 一生的长度和阶段 | 花园的时间轴推进时，按这个节奏发芽、开花、结果、衰老、飘散 |
| 叶、花、茎 | Vine 工具用它们长成藤蔓；Fill 工具用这株花长满画出的体积 |
| 环境性格 | 决定 Sun、Water、Wind 的滑杆和画刷对它的影响有多强：高矮、茂密、叶子大小、开花多少、朝向太阳、顺风倒向、摆动幅度 |

---

## 9. 发现的问题和缺口（只记下来，没有改）

1. **界面上有中文。** 造型和风格的控件标签是中英双语，例如 "Bend 弯曲度"、"Translucency 透光"；部位按钮用了拼音 "Huaxin"、"Hualei"。这些都和"玩家界面只用英文"的规则不一致。
2. **果实不能在编辑器里调。** Parts 里没有 Fruit，第 4.7 节的参数玩家都碰不到。
3. **滑杆不显示数值，也不显示任何提示。** 玩家网站的样式（play.css 的 `.pl-app :is(.hint, .zh, .dim, .ctl-value …) { display: none }`）隐藏了数值和所有说明文字。玩家看不到现在是多少 cm 或多少 °，也看不到 "Piece colors need Pieces or Fused"、"Material B is … change it in the Lab" 这类提示。
4. **Styling 太专业。** 16 种材质、55 种图案、纹理输入、遮罩……对普通玩家来说是专业软件级别的面板。可以考虑默认只显示配方图块，详细参数收进 "More"。
5. **第二材质只能去 Lab 改。** Mix 打开后，材质 B 在 Construct 里只能调遮罩。
6. **选 Whole 时 Advanced 几乎是空的。** 只有 Spike 和 Cluster 时有 Flowers 滑杆。
7. **Classification 会覆盖整株。** 点一下就把当前的造型和风格全部换掉，不能撤销，也没有确认。
