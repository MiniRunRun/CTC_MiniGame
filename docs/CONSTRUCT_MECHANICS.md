# Construct 机制说明（给玩家的部分）

写于 2026-12-10，依据当时的代码（`src/play/Construct.tsx`、`src/ui/Panel.tsx`、`src/play/playStore.ts`、
`src/plant/response.ts`）。只写**玩家在网页上能看到、能操作的东西**。Builder / Lab 等开发用页面不在范围内。

界面文字一律是英文；本文中括号里的英文就是玩家在屏幕上看到的字样。

---

## 1. 总流程

```
Title（标题页）
  → Construct（我的花：一排植物）
      → Edit（编辑器：造型 + 风格 + 环境性格）→ Save Your Preset → 回到 Construct
  → Garden（花园：把花种下、画环境、画藤蔓）
```

- 玩家的所有花都保存在浏览器里（localStorage）。
- 第一次打开时，Construct 里已经有几株默认的花：来自站长设定的 starters，没有设定时是菊科、兰科、百合科各一株。
- 花园里能种的就是 Construct 里的这些花：花园的 **Your plants** 抽屉列出它们。

---

## 2. Construct 页：我的花

一排 3D 的花，当前这株在中间。

| 操作 | 效果 |
| --- | --- |
| 左右箭头（◀ ▶），滚轮或触控板 | 切换到上一株 / 下一株（循环，缓入缓出地滑动） |
| 拖动中间的花 | 只旋转、俯仰这一株，松手后带惯性 |
| 点中间的花，或 **✎ Edit (名字)** | 进入编辑器 |
| 点旁边的花 | 把它换到中间 |
| **+ New flower** | 弹出 17 个植物科（Pick a species），选一个就以它为起点新建并进入编辑器 |
| **Delete** | 页面内确认（"This can't be undone."）后删除 |
| 底部时间轴 | 拖动看这株花一生的样子（种子 → 发芽 → 幼苗 → 营养生长 → 开花 → 结果 → 衰老 → 枯死）；拖到最右是长成的样子 |
| **Garden →** | 去花园（至少要有一株花） |

---

## 3. 编辑器

编辑器按设计稿 1728 × 1117 的画面排版，整体缩放以适应窗口。中间是 3D 的花，可以旋转、缩放。

### 3.1 选部位

- 鼠标移到花上，对应的部位会发光；点一下就选中它。点空白处回到 **Whole**（整株）。
- 也可以在左侧 **Parts** 里直接点：**Whole · Leaves · Petals · Stem · Huaxin（花心）· Hualei（花蕾/萼片）**。
- 选中的部位决定左边 **Advanced** 显示哪组滑杆，以及右边的风格作用在哪个部位上。

### 3.2 左侧面板：Plant Form（造型）

各段可以点标题折叠或展开（动画是缓入缓出）。

**Structure（整体结构）**，六选一：

| 按钮 | 含义 |
| --- | --- |
| Single | 单茎单花 |
| Branches | 分枝，多朵花 |
| Spike | 穗状花序（一串花沿茎排列） |
| Cluster | 聚集花序（一簇花） |
| None | 没有花（只有茎叶，如蕨类） |
| Tree | 树 |

选 Spike 或 Cluster、且部位是 Whole 时，Advanced 里会出现 **Flowers**（花的数量，3–30）。

**Advanced：选中部位的形状**

| 部位 | 可调参数 |
| --- | --- |
| Stem 茎 | Shape（straight 直 / curved 弯 / spiral 螺旋）、Bend 弯曲度、Length 长度、Thickness 粗细、Lean 倾斜、Direction 生长方向、Color、Branching 分枝数量 |
| Leaves 叶 | Shape（heart 心形 / oval 椭圆 / slender 细长 / serrated 锯齿 / succulent 多肉 / compound 复叶 / drawn 手绘）、Number 数量、Size 大小、Arrangement（互生 / 对生 / 轮生 / 莲座 / 顶生叶冠）、Angle 生长角度、Color、Eaten when dying（枯死时的虫洞） |
| Petals 花瓣 | Shape（round 圆 / pointed 尖 / wavy 波浪 / drawn 手绘）、Number、Symmetry（辐射 / 两侧）、Layers 层数、Layering 层次、Layer Gap 层间距、Size、Curvature 弯曲程度、Spread 张开角度、Color |
| Huaxin 花心 | Type（disc 盘 / column 柱 / stamens 雄蕊）、Size 直径、Height 突出程度、Density 密度、Color |
| Hualei 萼片与花蕾 | Sepal Count、Sepal Shape、Bud Shape、Bud Count、Color |

"drawn" 形状可以自己画轮廓（叶子、花瓣、萼片、花蕾）。

每个部位还有一组 **Build（构造方式）**：

| 方式 | 说明 | 可调参数 |
| --- | --- | --- |
| Smooth 平滑 | 普通的连续表面 | （无） |
| Pieces 拼块 | 用几何小块（cube / sphere / gem / cone / torus / capsule）拼出这个部位 | Count、Size、Variation、Tilt、Width、Thickness、Align（顺着走势 / 网格） |
| Fused 融合 | 把小块融成一体的软形状 | Blend 融合度、Detail 精度；花瓣可选融合每一片，或融合整朵花（含花梗长度和粗细） |

**随机（Mild · Medium · Wild）**，在左侧面板底部：

| 按钮 | 效果 |
| --- | --- |
| Mild | 在同一个科里随机，还是同一种花的样子 |
| Medium | 变化到一半 |
| Wild | 什么都可能变 |

随机时颜色保留。

### 3.3 右侧面板：Styling（风格）

- **Recipes（配方图块）**：内置的起始配方加站长保存的 Lab 配方。点一下，就把它的颜色、材质、第二材质和动态套到当前部位上；选 Whole 时套到所有部位。
- 选了具体部位后，下面会出现这个部位的详细风格：
  - **Color**：Color By（按部位 / 沿长度 / 上下 / 朝向 / 噪声 / 每块 / 图片 / 方向），以及 2–5 色的渐变 Ramp。
  - **Material**：16 种，分别是 Natural 自然、Pearl 珍珠、Dream 梦境、Glitch 故障、Hydra 故障纹理、Frost 磨砂、Heat 热感、Aura 光晕、Halftone 网点、Dither 抖动、Paint 绘画、Ink 水墨、Toon 木刻卡通、Pixel 像素、PS1、Airbrush 喷枪。每种都有自己的参数。
  - **Mix**：叠加第二种材质（开 / 关）。
  - **Motion**：None 静止、Sway 摇摆、Pulse 呼吸、Glitch 故障、Pattern 图案流动，可调强度和速度。
- **Randomizer**（右侧底部）：随机套用一个配方。

### 3.4 顶部

- **XYZ 小卡片**：拖动来旋转视角。
- **数据小卡片**：
  - 显示这株花看起来像哪个**植物科**（例如 Asteraceae），以及最多三个**环境性格**词：
    - Sun-loving / Shade-loving（喜光 / 耐阴）
    - Thirsty / Drought-hardy（喜水 / 耐旱）
    - Flexible / Sturdy（柔软 / 坚硬）
    - Sun-tracking（追光）
    - 没有明显特点时显示 Easygoing
  - **Adjust**：展开 4 个滑杆（Sun、Water、Wind bend、Sun tracking）。规则如下：
    - 默认值都是根据造型自动算出来的：
      - 喜光和耐旱来自植物科的分类；
      - 柔软度来自茎的长度和粗细之比；
      - 追光来自花瓣张开的程度。
    - 拉过的滑杆会标上 "· set"，只保存改过的那几项，其余继续跟着造型变化。
    - **Auto** 清除所有手动设定。
  - 这些性格只影响植物在花园里**被环境塑造的程度**，不会让植物死掉。
- **Classification（抽屉）**：
  - 顶部可以拉下的一排植物科缩略图。
  - 鼠标移上去会显示名字，缩略图会慢慢转动。
  - 点一个，就把当前的花换成那个科的样子（只保留生长时间的设定）。
- **Name your Flower**：给这株花起名字。
- **右上角导航**：
  - **← Back**、**Garden**：离开前会在页面内问 Save / Don't save / Cancel。
  - **Tips**：重新显示提示。
  - **☰** 菜单。
- **Flat / Glass / Gloss**：整个玩家网站的界面外观，每个页面都可以切换。

### 3.5 底部

- **时间轴**：拖动看这株花一生中任何一天的样子，鼠标移上去会显示生长阶段的名称。一生有多长是由造型自动算出来的（例如树的一生更长）。
- **Save Your Preset**：保存后回到 Construct 页。保存时会：
  - 关掉时间轴预览，保存的是长成的样子；
  - 把死亡方式统一设为"飘散"（玩家不能选择植物怎么死）。

---

## 4. 在花园里的作用

在 Construct 里做的花，在花园里会这样被使用：

- **Plant 笔刷**：在 Your plants 里选这株花，在地面上画就能种下。
- **Vine 工具**：沿着画出的线，用这株花的叶子、花和茎长成藤蔓。
- **Fill 工具**：让这株花长满画出的体积。
- **环境**：Sun、Water、Wind 的全局滑杆和局部画刷都会改变它的样子，包括高矮、茂密、叶子大小、开花多少、朝向太阳、顺风倒向。改变的程度取决于 3.4 节里的环境性格。

---

## 5. 发现的问题和缺口（供决定是否要改）

1. **果实不能在编辑器里调。** Parts 里没有 Fruit。果实的形状参数已经存在（数量、形状、大小、粗细、弯曲、下垂、宿萼），但玩家只能通过 Classification、随机或预设得到果实，没法直接调。
2. **Huaxin、Hualei 用的是拼音。** 和"玩家界面只用英文"的规则不一致，可以改成 Center 和 Buds。
3. **滑杆不显示数值。** Construct 里隐藏了数值，环境性格的滑杆只好把词写进标签。其他滑杆的位置是否需要数值或文字提示，可以再定。
4. **Styling 的详细参数非常多。** 16 种材质各有自己的一组参数，对普通玩家偏专业。可以考虑默认只显示配方图块，详细参数放进折叠区。
5. **Whole 下的 Advanced 几乎是空的。** 只有 Spike 和 Cluster 时会出现 Flowers 滑杆，其他结构下是空白。可以考虑放整株的参数，例如总高度。
