# Growing State 生长状态 — 研究与方案 (2026-12-07)

Status: **research / proposal**, nothing built yet. Owner answers and video notes: §7 and §8 (at the end). 目标(owner):植物"完全 / 尽可能按照真实世界的伸长方式"生长,
用 owner 找到的延时摄影(time-lapse)视频做参照和校准。

一句话结论：**每个器官(节间、叶、花蕾、花、果)有自己的"出生时间 + 生长曲线",整株的样子 = 某一时刻所有器官
年龄的总和**。这正是植物学和图形学里公认的做法(Prusinkiewicz 的 timed L-system / 生长函数;GreenLab / AMAP
的"生长周期 + 器官年龄")。我们的代码已经有一半准备好了(`Placement.scale`、`Placement.openness`、按器官的
InstancedMesh),所以不需要重写，主要是加一个"时间 → 每个器官的年龄 → 现有参数"的层。

---

## 1. 真实植物是怎么长的(延时视频里能看到 / 能量的东西)

### 1.1 每个器官都是 S 形曲线(sigmoid),不是整株等比放大

- 一片叶、一个节间、一朵花、一个果，各自的大小随时间都是 **慢 → 快 → 慢 → 停**(determinate growth)。
- 最适合我们的公式是 **Beta growth function**(Yin et al. 2003):在明确的生长期 [0, tₑ] 里，开始和结束时
  生长速度都正好是 0(logistic / Gompertz 永远到不了 0,做动画会"永远在长一点点")。

  ```
  w(t) = w_max · (1 + (tₑ − t)/(tₑ − tₘ)) · (t / tₑ)^(tₑ / (tₑ − tₘ))     0 ≤ t ≤ tₑ ,  w = w_max 之后
  ```

  - `tₑ` = 这个器官长完要多久(duration)
  - `tₘ` = 长得最快的时刻(0 < tₘ < tₑ;tₘ/tₑ 小 = 一开始就猛长，大 = 后劲足)
  - 只要 2 个数就能描述一条曲线，正好可以从视频里拟合出来。
- 植物学里常用 **相对生长速率 RGR**(每天长了自己的百分之几)来比较快慢;对我们来说，tₑ 和 tₘ 更直观。

### 1.2 器官是"一个接一个"出生的:plastochron / phyllochron

- 茎尖(顶端分生组织)每隔一段固定时间产生一个新的"节 + 叶"单元(metamer)。这个间隔叫 **plastochron**
  (原基间隔)或 **phyllochron**(叶片露出间隔)。农学里常用 **积温(thermal time, °C·日)** 表示，温度高长得快。
- 结果：**下面的节、叶先出生，先长完;上面的还在长**。真正在伸长的只有茎尖下面几个节间(生长区),
  所以茎是"从顶上往上推"长高的，而不是整根均匀拉长 —— 这是视频里最明显、也最容易被做错的一点。
- 茎的总高度 = 每个节间各自的 S 曲线加起来，自然就是整株的 S 曲线。

### 1.3 叶：先"露出"再"展开"

- 新叶出来时是**折叠 / 卷着的**,贴着茎往上竖;然后叶片变大，同时叶柄角度从竖直慢慢打开到最终角度，叶面从
  卷 / 折变平。视频里可量：叶长(基部到叶尖)、叶与茎的夹角、叶宽 / 叶长(展开程度)。
- 莲座(rosette):新叶永远在中心，外圈最老最大 —— 我们 layout 里"内圈小、更竖"的排法正好就是一个时刻的快照。

### 1.4 花：花蕾膨大 → 开放 → 凋谢

- **花蕾**:先慢慢变大(也是 S 曲线),萼片包着。
- **开放**:很多花在几小时到一天内完成，靠花瓣内外两面细胞伸长速度不同把花瓣"推开";花瓣在开放时还在
  变长。很多花受光、温度、湿度和昼夜节律控制，会**每天开、晚上合**(郁金香：花瓣内外两面最适温度差 10 °C)
  (van Doorn & van Meeteren 2003;van Doorn & Kamdee 2014)。
- **凋谢**:花瓣下垂、边缘卷、颜色变暗 / 变褐、最后掉落;果实开始长大。
- 花序的顺序：**穗状 / 总状(spike)从下往上开**(下面的老);**伞形(cluster)一般从外圈往中心开**;
  单花 = 顶端一朵最早。

### 1.5 运动：回旋转头(circumnutation)和向光 / 向地

- 正在长的茎尖、卷须、花梗会**画椭圆 / 螺旋地转头**,周期从几分钟到几小时(小麦胚芽鞘约 150 分钟),
  幅度因种类而不同(菜豆茎尖半径约 10 cm)。Darwin 1880 年《植物的运动本领》第一次系统记录。延时视频里
  植物"像在跳舞"就是这个。**只有在长的部分会转，长完就停**。
- 向光性(弯向光)、负向地性(茎往上)让茎尖慢慢"找"方向;我们的 Lean / Direction 可以看成最终结果。

### 1.6 从视频里要量什么(每段视频)

| 量什么 | 怎么量 | 得到 |
|---|---|---|
| 视频时间 ↔ 真实时间 | 延时间隔(例如 1 帧 = 10 分钟),或画面里的时钟 / 昼夜 | 时间轴(小时) |
| 茎尖高度 | 每隔 N 帧点一下茎尖和地面 | 茎的总 S 曲线 |
| 每个节的高度 | 点每个节(叶着生点) | 每个节间的出生时间 + tₑ、tₘ → plastochron、生长区长度 |
| 每片叶的长度 + 角度 | 点叶基和叶尖 | 叶的出生时间、tₑ、tₘ,角度打开曲线 |
| 花蕾直径 | 点两侧 | 花蕾膨大曲线 |
| 花开放 | 花冠直径或花瓣与轴的角度 | 开放曲线(openness 0→1),开放时长，是否昼开夜合 |
| 凋谢 | 花瓣角度回落、掉落帧 | 衰老开始时间、时长 |
| 茎尖轨迹 | 每帧点茎尖(或自动追踪) | 回旋转头的周期和幅度 |

工具：**Tracker**(Open Source Physics,免费开源):按住 Shift 点一下就记一个点并自动跳到下一帧，也有自动追踪，
可导出 CSV。也可以以后在我们自己的 dev 页里做一个简化版(见第 4 节)。

---

## 2. 现成的模型(怎么把上面这些变成程序)

| 模型 | 核心想法 | 对我们的用处 |
|---|---|---|
| **Timed / parametric L-system**(Prusinkiewicz & Lindenmayer 1990,*The Algorithmic Beauty of Plants* 第 6 章) | 每个器官带一个"年龄"参数，按规则出生，按**生长函数**连续变大;离散出生 + 连续生长 | 正是我们要的结构：器官出生顺序 + 每个器官一条曲线 |
| **Animation of Plant Development**(Prusinkiewicz, Hammel & Mjolsness, SIGGRAPH 1993) | 离散的 L-system 规则 + 连续的微分方程，做出平滑的生长动画(没有跳变) | 证明"出生事件 + 连续曲线"可以做到动画里看不出跳变 |
| **AMAP / GreenLab**(de Reffye, Hu 2003 起) | 按**生长周期**(恒定积温)出生器官;植物 = 一堆不同"生理年龄"的单元;再加光合 / 分配 | 以后接上花园的阳光、水分:生长周期变慢 / 器官变小，而不是另写一套 |
| **Space colonization**(Runions, Lane & Prusinkiewicz 2007) | 树枝向空的空间长 | 以后"树"模式长枝条时可参考，现在不用 |
| **4D 点云分析生长**(Li et al. SIGGRAPH Asia 2013) | 从扫描序列里找出发芽 / 分叉事件，再合成生长动画 | 说明"从真实录像抽出事件 + 曲线 → 驱动 3D 模型"是可行的路线 |

**选择**:不用完整的 L-system 引擎(我们的形态已经由 `layout.ts` 按参数生成),而是借用它的**时间部分**:
给 layout 生成的每个器官一个出生时间和一条 Beta 曲线。形态继续由现有参数决定，最终形态 = 现在玩家设计的样子。

---

## 3. 映射到我们的代码

### 3.1 现在已经有的

- `layout.ts` 的 `Placement` 已有 `scale` 和 `openness`(穗状花序已经用"上面小、半开"模拟年轻花朵)。
- `assemble.ts` 按 openness 缓存花瓣 / 萼片的环形排布(`ringsFor(openness)`)→ 花开放只要换 openness。
- 每种器官一个 `InstancedMesh`(Plant.tsx):每帧只改实例矩阵很便宜，几何体不用重建。
- `parts.ts` 注释里已经预留："adding a feature to every part (e.g. Growing State) is a one-place change"。
- `animation.ts` 已经有 per-copy `anchor` 和顶点着色器注入 → 回旋转头可以加在这里。
- `taxonomy.ts` 每个科已有需求(阳光 / 水 / 风)→ 再加一组"生长节奏"。

### 3.2 建议的结构

```
PlantSpec.growth            整株：时间 t(天)、播放 / 暂停、速度、阶段预设
PartSpec.growing            每个部件：tₑ(时长)、tₘ/tₑ(最快时刻)、起始大小、展开 / 衰老设置
taxonomy PlantClass.growth  每个科的默认节奏(plastochron、各器官时长),选科 / 分类时自动填

src/plant/growth.ts (纯逻辑，新)
  beta(t, te, tm)                              Beta 生长函数
  schedule(spec, layout) → 每个器官的出生时间       (节间、叶、花蕾、花、果)
  stateAt(schedule, t)  → 每个器官的 size / openness / unfold / senescence(0–1)
```

**出生顺序(schedule)** —— 全部由现有 layout 推出来，不用玩家手填:

1. 节 k(从下往上)出生于 `k · plastochron`;节间 k 在出生后按自己的 Beta 曲线伸长 → 茎长度和每片叶的位置。
2. 叶跟着它的节出生，再晚一点展开(角度从竖直到 `angle`,叶面从卷到平)。莲座 / 顶生叶冠：外圈先、内圈后。
3. 营养生长结束后茎尖变成花：花蕾膨大 → 开放。花序顺序：spike 从下往上;cluster 外圈先;branched 主花先、
   侧枝后;tree 枝条先长、花后开。
4. 花开放一段时间后衰老(花瓣下垂 / 变色 / 掉落),同时果实按自己的 S 曲线长大。

**每帧怎么画(按代价从低到高)**

| 器官 | 怎么随时间变 | 代价 |
|---|---|---|
| 叶、花蕾、果、整朵花 | 实例矩阵的缩放 = `size(t)`;叶的倾角从竖直插值到最终角度 | 很低(只改矩阵) |
| 花瓣开放 | `openness(t)` → `ringsFor(openness)`;把 openness 量化成 ~32 档，缓存就够用 | 低 |
| 叶展开(卷 → 平) | 顶点着色器里沿中脉(`aAcross`)折叠，一个 0–1 uniform / 每实例属性 | 低 |
| 茎长高 | 方案 A:每帧重建茎的管子(只有几根管子，几毫秒);方案 B:按 `aAlong` 在着色器里截断 + 每个节间的拉伸表 | A 简单;茎用 Pieces/Fused 时用 B |
| 衰老(褪色、下垂) | 材质 uniform:从叶尖 / 花瓣边缘开始变褐(`aAlong`),弯曲度加到 curvature | 低 |
| 回旋转头 | `animation.ts` 加一项：只对正在长的部分(按 anchor 高度和生长速度)画椭圆偏移，周期按真实小时换算 | 低 |

最终形态(t = 终点)和现在完全一样，所以**不影响现有的造花流程**:Growing State 只是在时间轴上往回看。

### 3.3 界面(建议)

- 整株：**时间轴滑块**(种子 → 幼苗 → 营养生长 → 花蕾 → 开花 → 结果 → 衰老)+ 播放按钮 + 速度。
- 每个部件的 Growing State 面板：时长、快慢形状(tₘ)、开始大小;花多一个"昼开夜合"开关;
  "按植物种类自动"按钮(用 taxonomy 的默认值)。
- 一个小的曲线预览(size 随时间),让玩家看到 S 形。

---

## 4. 用 owner 的视频校准(推荐流程)

1. **每段视频先写清楚**:植物种类(对应哪个科)、拍摄间隔(1 帧 = 几分钟)、大概温度 / 光照。
2. **打点**:用 Tracker(或我们之后做的 `growth-calibrate` dev 页：读视频，逐帧点"茎尖 / 节 / 叶尖 / 花直径",
   导出 CSV)。每个器官每 5–20 帧点一次就够，S 曲线只需要 2–3 个参数。
3. **拟合**:对每个器官拟合 `出生时间 + tₑ + tₘ`(最小二乘;浏览器里网格搜索就够快),再算：
   - plastochron = 相邻节出生时间的平均差
   - 各器官时长和 plastochron 的比例(换算成"节奏",和绝对速度无关)
   - 花：开放时长、开放后多久开始衰老、昼夜节律
   - 回旋转头：周期、幅度(相对茎长)
4. **写进 taxonomy**:每个科一组 `growth` 默认值;视频来自哪个品种，记在注释里。
5. **对照检查**:dev 页把视频和我们的模型并排播放(同一时间轴),和这次 TSL 纹理对照的做法一样。

---

## 5. 分阶段实施(建议)

1. **v1 时间轴 + 器官 S 曲线**:`growth.ts`(Beta、schedule、stateAt)、整株时间滑块、
   叶 / 花蕾 / 花 / 果的缩放和开放、茎按节间长高(方案 A)。先用文献里的大致比例，不等视频。
2. **v2 展开和衰老**:叶从卷到平、花瓣下垂 / 变色 / 掉落、果实接着长;花昼开夜合。
3. **v3 校准**:dev 打点 + 拟合页，用 owner 的视频把每个科的节奏填进 taxonomy。
4. **v4 运动**:回旋转头、向光;以后接花园的阳光 / 水分(GreenLab 思路：环境好 → 生长周期快、器官大)。

## 6. 需要 owner 确认的问题

1. **视频链接**:请发给我，并尽量说明植物种类和拍摄间隔。最有用的是：一段整株从幼苗到开花(看节和叶的顺序)、
   一段花蕾到开花到凋谢的近景、一段能看到茎尖转圈的。
2. **时间怎么呈现**:玩家拖滑块看任意时刻(编辑器式)?还是在花园里真实地一天天长(游戏式)?还是两者都要?
3. **从哪里开始**:从种子发芽(包括子叶、出土)开始，还是从小苗开始?
4. **结束**:要不要包括凋谢、结果、枯萎(死亡)?
5. **真实时间比例**:一个完整周期在游戏里多长(例如 1 分钟播完 = 60 天)?
6. Growing State 的参数要不要让玩家逐个部件调，还是默认全部"按植物种类自动"、只给高级用户调?

## 7. Owner 的决定(2026-12-07)

| 问题 | 回答 | 对设计的影响 |
|---|---|---|
| 时间怎么呈现 | **两种都要**:编辑器里拖滑块看任意时刻 + 花园里真的一天天长 | 同一个 `stateAt(schedule, t)`:编辑器的 t 来自滑块，花园的 t 来自游戏日历(以后再乘环境系数) |
| 从哪里开始 | **从播种、种子发芽开始** | 要加新的器官：种子、根(胚根)、下胚轴弯钩、子叶(见 §8.2) |
| 结束到哪里 | **包括凋谢、结果、枯死** | 衰老分两层：单个器官(花谢、叶黄)和整株(变黄 → 干枯 → 倒伏) |
| 时间比例 | **按每个植物种类分别设** | taxonomy 每个科一个 `growth` 节奏表(总周期天数 + 各阶段比例) |
| 调参 | **默认按种类自动设好，owner 再调** | 每个部件的 Growing State 面板显示自动值，可改、可"恢复自动" |

## 8. Owner 视频的笔记 ([youtube QYMPB9Wkw6s](https://www.youtube.com/watch?v=QYMPB9Wkw6s), "I filmed 20 Plants for 3653 Days")

### 8.1 好消息：视频本身就是校准数据

- 每个画面左上角都有 **"Day N" 天数** 和 **温度**(例如 21 °C)→ 不用知道拍摄间隔，直接读出真实天数;
  温度还能算积温。
- 种子发芽的片段是**贴着玻璃从侧面拍的**,能看到土里的根和下胚轴。
- 20 个章节几乎都对应 taxonomy 里已有的科(很多科本来就是按 owner 这份植物清单加的):

| 时间 | 植物 | 科(taxonomy) | 看得到的阶段 | 用来校准 |
|---|---|---|---|---|
| 0:00 | Burro's Tail 玉珠帘 | 景天科 Crassulaceae | 扦插 → 垂枝变长(Day 0 → 253) | 多肉：很慢、叶一颗颗冒出 |
| 1:08 | Mouse Melon 拇指西瓜 | 葫芦科 Cucurbitaceae | 发芽 → 攀爬藤 → 小瓜 | 藤、卷须转头、果实 |
| 2:20 | Kiwano 火参果 | 葫芦科 | 发芽 → 藤 → 带刺果实 | 同上 |
| 3:22 | 厨余再生 | (多种) | 从切下的根部长新叶 | 不用 |
| 4:12 | Prickly Pear 仙人掌 | 仙人掌科 Cactaceae | 种子 → 小苗 → 一节节长出新茎节(Day 0 → 124+) | 仙人掌：分节生长 |
| 5:01 | Alien Succulent | 番杏科 Aizoaceae(**还没有这个科**) | 种子 → 密丛 | 以后加科时用 |
| 5:59 | Jalapeño 辣椒 | 茄科 Solanaceae | **完整一生**:发芽(侧拍)→ 子叶 → 真叶 → 分枝 → 白花(约 Day 98–118)→ 果(约 Day 134–148) | **主校准样本** |
| 7:11 | 生态瓶 | (容器) | 苔藓、小植物长满瓶 | 不用 |
| 8:08 | Golden Berries 灯笼果 | 茄科 | 发芽 → 灌丛 → 灯笼果 | 茄科第二样本、宿萼(husk)长大 |
| 9:13 | Avocado 牛油果 | 樟科 Lauraceae | 种子裂开 → 主根 → 茎 → 叶冠 | 大种子发芽、树 |
| 11:16 | Snake Plant 虎尾兰 | 天门冬科 Asparagaceae | 剑叶一片片从土里竖着长出(Day 35 → 170) | 基生叶：直立、不展开角度 |
| 12:19 | Snake Fruit 蛇皮果 | 棕榈科 Arecaceae | 发芽 → 第一片折扇叶 | 棕榈：叶从中心抽出 |
| 13:30 | Kale 羽衣甘蓝 | 十字花科 Brassicaceae | 子叶 → 莲座 → 长高(Day 13 → 185) | 莲座：中心出新叶 |
| 14:41 | Zucchini 西葫芦 | 葫芦科 | **完整一生**:Day 9 出土 → Day 15 第一片真叶 → Day 31–42 大叶 → Day 50 黄花 → Day 56–81 结瓜、采收 | **主校准样本**(花开放、果实 S 曲线) |
| 15:44 | 多肉瓶 | 景天科等 | 多肉在瓶里慢慢变大 | 不用 |
| 16:52 | Potato 土豆 | 茄科 | **完整一生 + 枯死**:约 Day 20 出土 → 营养生长 → 约 Day 199 开花 → Day 222+ 整株变黄、干枯、倒下 → 收获(234 天) | **枯死阶段的样本** |
| 18:11 | Lychee 荔枝 | 无患子科(**没有**) | 种子 → 小苗 | 以后 |
| 19:14 | Monstera 龟背竹(种子) | 天南星科 Araceae | 发芽 → 心形小叶 → 叶越来越大、开始裂(Day 68 → 237) | 叶形随年龄变化 |
| 21:01 | Jackfruit 菠萝蜜 | 桑科 Moraceae | 发芽 → 小树苗 | 树苗 |
| 21:40 | Oak 橡树 | 壳斗科(**没有**) | 橡子 → 小树 | 以后 |

### 8.2 种子发芽长什么样(辣椒侧拍 6:04–6:21)

1. Day 0–7:种子在土里，先长出**胚根**(向下)。
2. Day 9:**下胚轴弯成钩**往上顶(弯钩保护顶端)。
3. Day 11:钩顶出土面，种皮还套在子叶上。
4. Day 14:钩伸直、种皮脱落、**两片子叶**张开。
5. Day 21–26:子叶变大，中间长出第一对真叶 → 从这里开始就是现在的 layout(节、叶一个接一个)。

所以发芽阶段需要 4 个新"器官":种子、根、下胚轴(带弯钩的那段茎)、子叶。土面以下默认看不到;
以后可以加一个"透明花盆 / 剖面"视图(像视频一样)。

### 8.3 生命周期的阶段(用于时间轴，按每个科的总天数缩放)

| 阶段 | 内容 | 西葫芦 | 辣椒 | 土豆 |
|---|---|---|---|---|
| 播种 → 出土 | 胚根、弯钩、出土 | 0 → 9 天 | 0 → 11 天 | 0 → ~20 天(块茎) |
| 子叶 → 营养生长 | 节和叶依次出现 | 9 → 50 | 11 → ~98 | 20 → ~199 |
| 开花 | 花蕾 → 开放 → 谢 | 50 → | ~98 → | ~199 → |
| 结果 | 果实 S 曲线 | 56 → 81 | ~134 → 148 | 地下块茎 |
| 衰老 → 枯死 | 整株变黄、干枯、倒伏 | (视频在采收前结束) | (未拍到) | ~222 → 234 |

(以上天数是看截图读的，正式校准时逐帧打点再拟合。)

### 8.4 下一步

1. **v1**:`growth.ts`(Beta 曲线、schedule、stateAt)+ 编辑器时间滑块;发芽阶段(种子、根、弯钩、子叶)+
   节 / 叶 / 花 / 果依次生长 + 衰老枯死;taxonomy 每个科的默认节奏先用 §8.1 / §8.3 的大致数字。
2. **校准页**:dev 页里打开视频(或 owner 下载的文件),逐帧点器官，读屏幕上的 Day N,拟合曲线，结果写回 taxonomy。
3. 花园里的"真实一天天长"接在同一个 `stateAt` 上。

## 9. 为什么 v1 看起来假:参考做法和改进清单(2026-12-07)

v1 用的是"每个器官一个出生时间 + 一条 S 曲线",这和 Prusinkiewicz 1993(dL-system)、Codrops "Still"(2026)
的核心做法是一样的,时间顺序本身没问题。假的原因主要在**形状**和**运动**,不在时间表:

### 参考做法(查到的、能直接借的)
- **Prusinkiewicz, Hammel, Mjolsness 1993, *Animation of Plant Development***:器官用三次 Hermite 生长函数
  `x(t) = −2Δx/T³·t³ + 3Δx/T²·t² + x_min`,首尾增长速度为 0,保证整株高度一阶连续。**长的不只是长度,
  还有分枝角度**(角度也按生长函数从小变大)。花瓣/萼片是由小分枝结构控制点撑起的 Bézier 面,结构的
  段长和角度按生长函数变化,所以花苞→开花→结果是形状在变,不是缩放。论文自己承认没解决:器官(花瓣、
  叶、果)生长的真实形状变化和萎蔫。
- **Codrops "Still" (WebGPU 花园, 2026)**:每个器官一个 0–1 growth 值;茎是"生长前沿"向上推进
  (片元超过 growth 就丢弃)+ 每圈半径 `startScale + growth·(1−startScale)`;叶子在生长前沿经过它的
  挂点时开始长(`smoothstep(attachT, attachT+window, stemGrow)`);**叶子从紧紧卷着慢慢展开**;
  每片花瓣用 id 的 hash 错开时间,避免重复感;死亡时花瓣先掉、叶子往回收。
- **Tian, *Plant Grow Shader* (PUBG Mobile, 2022)**:按顶点距离做生长会出现一条"切割线",很假;改成
  **每个独立部件(一片叶、一片花瓣)一个值**,从自己的基部(pivot)长出来。
- **Ijiri et al. 2008, 花开放模拟**:花开是花瓣内外两层生长速度不同 → 花瓣曲率变化;开花时花瓣
  主要在最后几天猛长,并且向外翻卷。
- **Pirk/Neubert et al. 2012, *Capturing and Animating the Morphogenesis of Polygonal Tree Models***:用
  异速生长规则(allometry)从成株倒推幼年形态,幼株不是成株的缩小版。
- **Bastien & Meroz 2016 / Agostinelli et al. 2020**:茎尖回旋运动(circumnutation)= 茎周围生长速度差,
  茎尖画圈,茎越长圈越大。延时视频里"活"的感觉主要来自这个和叶子的昼夜运动。

### v1 假在哪(对照上面)
1. **叶子是成年叶整体缩小**。真实幼叶沿中脉对折或卷着、颜色更浅更黄绿、叶柄很短、比例更窄;我们只
   改了大小和与茎的夹角。→ 加"展开"变形:半片叶绕中脉折起 `(1−unfold)·~80°`,叶尖向内卷,颜色变浅。
2. **花苞和开花是缩放 + 打开角度**。真实花苞花瓣紧裹在萼片里、绿色,开花前后花瓣才猛长、出颜色、
   向外翻卷;萎蔫是卷曲、下垂、皱缩,不是均匀缩小。→ 花瓣长度/宽度/弯曲按各自曲线变化,颜色从绿到花色,
   萎蔫时卷曲下垂。
3. **茎尖没有"顶芽"**。真实茎尖是一团挤在一起的小折叶(未伸长的节间);v1 里还没长的叶子直接消失。
   → 未展开的叶子以很小、折起的样子挤在茎尖。
4. **没有运动**。真实延时里茎尖画圈、叶子白天抬晚上垂、植物追光。v1 播放时植物是静止地变大。
   → 回旋运动(茎尖相位随时间转)+ 叶子按日周期上下摆。
5. **太整齐**。所有器官完全按公式排队,同一种叶子一模一样。→ 每个器官用 hash 加 ±15% 的时间、大小、
   角度扰动。
6. **镜头一直跟着缩放**,看不出"变大"。真实延时是固定机位。→ 加"固定机位"模式(按成株大小取景)。

### 建议 v2 顺序(效果从大到小)
叶子折叠展开 + 顶芽 → 花苞/开花/萎蔫形状 → hash 扰动 → 回旋运动和叶子昼夜运动 → 固定机位。

## 10. 挑出来最适合我们的做法(含 VegetationGeneratorThreeJS 代码阅读)

[achrefelouafi/VegetationGeneratorThreeJS](https://github.com/achrefelouafi/VegetationGeneratorThreeJS)(MIT,three.js +
TypeScript + Vite,和我们同一套技术栈)读了 `ivy.ts` / `tree.ts` / `flowers.ts` / `wind.ts`。它是常春藤和榕树,
不是有花草本,但"怎么让生长看起来自然"的几招可以直接搬。下面按**效果 / 工作量**排序,只保留适合我们
(layout.ts 摆位 + InstancedMesh + 每帧动画)的做法。

| # | 做法 | 来源 | 我们怎么用 | 改哪里 |
|---|---|---|---|---|
| 1 | **生长尖端是尖的**:正在长的茎最后一圈半径 ×0.15,不是平头圆管 | Vegetation `ivy.ts buildStemGeometry` | 生长中茎的顶端几段收成尖(顶芽),长完后恢复设计的粗细 | `stem.ts taperedTube` 加 `tipPinch`,`grownStem` 传入 |
| 2 | **幼叶折叠/卷着展开**,不是成年叶缩小 | Codrops "Still"(叶子 tight curl 缓开)、§9 | 叶片顶点按 `unfold`:两半绕中脉折起 `(1−u)·80°`、叶尖向内卷;颜色更浅黄绿 | 新的叶片 shader patch(per-copy `aUnfold` 属性,同 `aWither` 的做法) |
| 3 | **先猛长后慢停的缓动** `1−(1−t)³`(从芽里冲出来,再慢慢定型) | Vegetation `tree.ts growEase` | 叶、花瓣、果的"大小"用 ease-out,节间伸长保留 Beta S 曲线 | `growth.ts` 加 `easeOut`,换掉 leaf/fruit size 的曲线 |
| 4 | **花苞 → 花是两个形状交叉换,带弹簧"啵"一下**:`vel += (d·30 − vel·5.5)·dt`,欠阻尼会超过 1 再回来 | Vegetation `ivy.ts` 花 / `tree.ts` 无花果 | 播放时开花用这个弹簧,花苞缩掉的同时花放大;拖滑块时用同一公式的解析版(阻尼正弦) | `growth.ts flower()` 加 overshoot 项 |
| 5 | **花瓣各自错开**:每片花瓣用 id 的 hash 错开开放和掉落时间 | Codrops "Still"、Tian(按部件不按顶点) | 同一朵花的花瓣 ±10% 时间差,掉落时向外摊开再缩 | `assemble.ts` 花瓣循环里按 index hash 改 openness / petals |
| 6 | **每个器官都有一点不同**:大小、时间、颜色 `offsetHSL(hash)` | Vegetation `flowers.ts` | 叶/花/果 ±15% 出生时间、±10% 大小、±0.05 亮度 | `layout.ts`(时间、大小)+ per-copy 颜色属性 |
| 7 | **子结构跟着父结构一起长**(分枝是一个层级,小枝挂在大枝上一起放大) | Vegetation `tree.ts` hierarchy | 分枝上的叶和花按分枝的生长前沿出现,不按主茎 | `layout.ts` 分枝里的 `leafAt` / `flowerAt` 用分枝自己的时间 |
| 8 | **风是"叶柄上的铰链"**:按风向·叶面法线压弯 + 一阵阵扫过的阵风波 `sin(t − pos·dir)` + 每片叶不同相位的抖动 + 不对称限幅 | Vegetation `wind.ts` / `updateLeaves` | 我们已有 sway;可以换成这个模型,并加茎尖回旋(§9)和叶子昼夜抬落 | `scene/animation.ts` |
| 9 | **茎从下往上"露出来"**(drawRange 按环揭示) | Vegetation `ivy.ts`、Codrops | 不用:我们的茎是按节间伸长(更真实),只借尖端收尖 | — |
| 10 | **dL-system 角度也随时间长**(分枝角、叶柄角从小变大) | Prusinkiewicz 1993 | 已有叶子角度展开;加分枝角从贴着茎 → 设计角度 | `layout.ts` 分枝方向 |

| 11 | **花瓣开放时弯曲翻卷**(花苞里杯状内扣,开放时波动展开,凋谢时卷缩起皱) | Codrops "Still"(他们用 Blender 烘焙 VAT) | 用 shader 程序化做,任何形状的花瓣都适用 | `scene/bloom.ts`(per-copy `aBloom`) |
| 12 | **死亡时花瓣飘散、植株缩回** | Codrops "Still"(Die:茎和叶倒着缩回) | 可选死亡方式 Scatter:花瓣顺风飞走,然后把生长倒放 | `growth.ts makeGrower(death)`、`assemble.ts flyPetal` |
| 13 | **木刻卡通着色**(2 层量化光影 + 噪声边界 + 冷色阴影 + 描边) | Codrops "Still" | 新的画风材质 Toon | `scene/look.ts` LOOK_MODE 7 |

**不搬的:** Vegetation 的墙面爬藤、射线吸附、BVH;Codrops 的 VAT 烘焙动画(要 Blender 预烘焙);Ijiri 的花瓣
细胞级模拟和 Pirk 的倒推算法(太重,只取结论:幼年形态不是成株缩小)。

**建议 v2 实施顺序:** 1 尖端 → 2 叶子折叠展开 → 3 缓动 → 6 随机差异 → 4/5 开花弹簧和花瓣错开 → 7/10 分枝
→ 8 风和回旋。1–3 做完应该就能明显不那么"假"。

## 11. 任何形态都能生长 + 每个科有自己的开花方式(2026-12-07 研究，还没实现)

Owner 的问题：把花瓣改成 Fused 之后，之前做的开花 / 凋谢 / 飘散效果都没了。能不能做出任何形态的植物，都有它所属
科的生长方式?

### 11.1 现在为什么会丢(代码 + 浏览器确认)

- 生长效果是**挂在特定网格上的**:花瓣开放 / 卷曲(bloom.ts)、单片花瓣错开开放、凋落、被风吹走、按片消散，都只在
  `petals` 列表(每片花瓣一个实例，花瓣空间 +X 长度、+Y 正面)上做。
- Fused + "整朵花" 时，`parts.ts` 把花瓣换成 `buildFusedFlower()`:Marching Cubes 一次把所有花瓣**按完全开放的
  位置**熔成**一个固定网格**,画在 `heads` 列表上(每朵花一个)。`heads` 只有大小、颜色枯黄和整株消散。
  → 浏览器第 68 天(刚开花):整朵熔融花直接满开，没有花蕾闭合、没有开放过程、花瓣不会一片片落 / 飞走。
- Pieces 和"非整朵"的 Fused 仍然是一片片花瓣(还在 `petals` 列表),顶点仍在花瓣空间，所以弯曲 / 开放大体还在
  (这次没在浏览器逐个确认)。
- 每个科现在**只有时间不同**(`CLASS_TIMING`:多久发芽、开花、花期多长);**怎么开**(花瓣形状变化、开放顺序、
  开完的姿态)所有科都一样。

### 11.2 方向："生长骨架"和"外形"分开

生长只改**骨架**(每个器官在哪、开多少、枯多少、飞多远),外形(Smooth / Pieces / Fused / 材质)只是贴在骨架上的
皮。这样不管外形是什么，骨架一样会动。具体做法:

1. **每个网格顶点都记下"属于哪个器官"**(类似骨骼蒙皮):Smooth / Pieces 已经天然是一片一片的;Fused 在
   Marching Cubes 之后，对每个顶点看哪块(哪片花瓣 / 花心 / 花柄)的 SDF 最近，写入 `aOrgan`(第几片)和权重。
2. **熔融花跟着骨架动**:每朵花的每片花瓣有自己的开放角度(现在 assemble.ts 已经算好了每片的 `oi`、凋落、飞行),
   传给着色器(每朵花一张小数据纹理或 uniform 数组);顶点按 `aOrgan` 绕花瓣根部转到那片花瓣当下的角度，熔接处按
   权重混合，所以仍然是一整块光滑的形状，但会从闭合的花蕾慢慢张开、凋谢时收拢下垂。
   - 备选：按开放程度预先熔几档(例如 8 档)再挑最近的一档：简单，但每次改形状都要多算 8 次 Marching Cubes,档与档
     之间会跳。推荐上面的蒙皮做法。
   - 飘散死亡：熔在一起的花瓣不能飞散；熔融花改成整朵花从边缘开始按花瓣消散(用 `aOrgan` 错开每片的消散时间)。
3. **每个科一张"开花习性"表** `FLOWER_HABIT[科]`,和 `CLASS_TIMING` 并列，选 Auto 时自动填，也可以手调:

| 参数 | 意思 | 例子 |
|---|---|---|
| 花蕾姿态 | 花瓣在蕾里怎么收 | 包覆杯状(蔷薇)、折扇式褶叠(茄科)、竖直并拢(菊科舌状花)、扭转(兰科) |
| 开放顺序 | 哪些先开 | 同时；由外向内螺旋(蔷薇);菊科：舌状花先开，管状花从外圈向中心一圈圈开;花序自下而上(十字花科、唇形科) |
| 开完的姿态 | 满开时花瓣角度 | 平展(菊科)、杯形(蔷薇半开)、强烈反卷(百合)、星形平开(茄科) |
| 节律 | 一天内开合 | 只开一个早上(葫芦科);昼开夜合(部分菊科、仙人掌夜开) |
| 特殊 | | 兰科花蕾转 180°(倒置);禾本科没有花瓣，花药垂出;天南星科是佛焰苞展开 |

这些是常见的植物学描述(见 van Doorn & van Meeteren 2003 关于开花机制的综述),具体数值还要用 owner 的视频校准(§4)。

### 11.3 建议顺序

1. **先修 Fused 整朵花**:蒙皮式 `aOrgan` + 按花瓣开放 / 凋谢(直接解决 owner 遇到的问题)。
2. **开花习性表**:先做"开放顺序"和"开完的姿态"(最容易看出科的不同),接到 bloom.ts 和 assemble.ts。
3. 节律(昼开夜合)和特殊情况(兰科转向、禾本科、天南星科)放最后。

### 11.3b 已做:开花习性表(2026-12-08)

`src/plant/habit.ts` 的 `CLASS_HABIT`:每个科一组(开放顺序 + 错开程度、花蕾内卷 / 内弯 / 扭转、开放时整朵转向、
保持杯状、尖端反卷、花瓣掉落还是留在花上干枯)。盛开那一刻仍是设计的样子，习性只改"怎么开到那儿、怎么谢"。
**没做**:昼开夜合的节律 —— 播放时一生只有 ~20 秒，一天不到 0.2 秒，开合会变成闪烁;以后如果有"放慢看一天"的
模式再加。数值是按常见植物学描述估的，等用视频校准。

### 11.4 其他现有功能里，生长效果不完整或要改的(2026-12-07 检查)

| 功能 | 问题 | 怎么确认的 | 严重程度 |
|---|---|---|---|
| 花瓣 Fused + 整朵花 | 一整块固定网格，没有花蕾 / 开放 / 凋落 / 飞走(§11.1) | 浏览器第 68 天 | **已修**(2026-12-08,fusedRig.ts 蒙皮) |
| 茎 Fused | 茎每个生长帧都重新熔一次。**更正**:之前量到的"每步 1–2 秒"是测试标签页在后台被浏览器限速(1 帧/秒),不是真卡;真实开销每帧约 20 ms(开发模式翻倍),另外每帧都重建材质，花托熔融一次要 0.4 秒 | 浏览器测帧时间 | **已修**(2026-12-08:材质保留、生长时精度 40、颜色计算用网格查邻居;生产版播放约 9 ms/帧) |
| Dream / Glitch 材质 | 是自己的 ShaderMaterial,`canWither` 只认 Standard / Matcap → 没有枯黄、幼叶折叠、花瓣杯状 / 卷曲(位置开合和消散还在) | 代码 + 浏览器(Dream 花蕾花瓣是平直的) | 中 |
| Dream 光晕壳 | 只加了消散，没有折叠 / 弯曲 → 叶子折着时光晕还是展开的形状 | 代码 | 中 |
| 影子 | 阴影深度材质只有消散，没有风、折叠、花瓣弯曲 → 影子和形状对不上(已知) | 代码 | 低 |
| 花心(各种类型) | 只整体缩放，没有自己的生长(菊科管状花一圈圈开放做不了) | 代码 | 功能缺失 |
| 果实 / 宿萼 | 只整体缩放，没有颜色成熟过程(青 → 熟)、宿萼不会先包后张 | 代码 | 功能缺失 |
| Lab 实验室 | 没有生长(本来就是只看材质的地方) | 代码 | 不用改 |

修法都指向同一个方向(§11.2):生长写进"骨架"+ 共享一套顶点变形，让每种外形和材质都套上同一套效果。茎 Fused 另外要
改成在生长时只用缓存 / 降低精度，或生长中先画 Smooth、停下来再熔。

## 12. 花瓣怎么开:重做 (2026-12-13)

Owner:"花瓣开花的 animation 太快太草率了"。原因:Grow 把一生压进 5–10 秒,开花按真实天数只占 1 天 = 约 0.05 秒;再加
弹簧式过冲(springIn),看起来是"弹"开。真实的花(§1.4、下面的来源;数值是近似):

| 真实植物 | 我们怎么做 |
|---|---|
| 花蕾先胀很久(百合延时:4 天里长约 10 %、粗约 20 %),然后才打开 | 花蕾膨大时间 ≥ 开放时间的一半,S 曲线 (`growth.ts` flower) |
| 开放由花瓣内外两面 / 边缘生长不同推开,花瓣开放时还在长 | 花瓣边开边变长 78 % → 100 %,整朵花到开放 90 % 时才长足 |
| 从最外一圈开始,再到里圈(月季) | 仍按习性表的顺序;每片花瓣自己慢起慢停 |
| 不是整片一起翻 | 边缘先展平(0–0.8)→ 花瓣根部外倾(从 0.06 起,杯状的科更晚)→ 尖端最后松开(0.22–1) |
| 没有弹跳 | 去掉过冲;反卷的科(百合)尖端早一点松开 |

时间:花园里开一朵花的天数 = 0.55 ×(营养生长 + 花期)(`gardenStore.ts` OPEN_SHARE),Grow 共 11–18 秒,一朵约 3–4 秒。
Builder 里仍是真实天数。来源:百合延时 https://www.eurekalert.org/multimedia/839688 ;月季由外圈向里圈生长
https://www.jstage.jst.go.jp/article/jjshs1/83/4/83_CH-101/_article/-char/en (两条都只读了搜索摘要,没读全文);其余见 §1.4。

## Sources

- Prusinkiewicz, Hammel & Mjolsness 1993, *Animation of Plant Development*, SIGGRAPH 93 — https://algorithmicbotany.org/papers/animdev.sig93.html
- Prusinkiewicz & Lindenmayer 1990, *The Algorithmic Beauty of Plants* (timed L-systems, ch. 6) — https://algorithmicbotany.org/papers/#abop ; McCormack on timed L-systems — https://users.monash.edu/~jonmc/research/Papers/McCormack_DCC04.pdf
- Prusinkiewicz et al. 1988, *Developmental models of herbaceous plants for computer imagery purposes* — https://faculty.cc.gatech.edu/~turk/bio_sim/articles/plant_development_88.pdf
- Yin, Goudriaan, Lantinga, Vos & Spiertz 2003, *A flexible sigmoid function of determinate growth*, Annals of Botany 91:361–371, doi:10.1093/aob/mcg029
- van Doorn & van Meeteren 2003, *Flower opening and closure: a review*, J. Exp. Bot. 54:1801–1812, doi:10.1093/jxb/erg213; van Doorn & Kamdee 2014, *Flower opening and closure: an update*, J. Exp. Bot. 65:5749–5757
- GreenLab: https://greenlab.cirad.fr/GLUVED/html/P2_GLab/GL_intro.html ; Wang et al. 2024 review — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11654067/
- Phyllochron / plastochron — https://en.wikipedia.org/wiki/Phyllochron ; USDA chapter on leaf appearance — https://www.ars.usda.gov/ARSUserFiles/30980500/Kiniry%20Chapter%205.pdf
- Circumnutation: Stolarz 2009 review — https://pmc.ncbi.nlm.nih.gov/articles/PMC2676747 ; Darwin 1880, *The Power of Movement in Plants* — https://gutenberg.org/files/5605/5605-h/5605-h.htm
- Runions, Lane & Prusinkiewicz 2007, *Modeling Trees with a Space Colonization Algorithm* — https://algorithmicbotany.org/papers/colonization.egwnp2007.html
- Li et al. 2013, *Analyzing growing plants from 4D point cloud data*, ACM TOG 32(6) — https://geometry.stanford.edu/lgl_2024/papers/lfmccc-agp4pcd-13/lfmccc-agp4pcd-13.pdf
- Tracker video analysis tool — https://physlets.org/tracker/
- Owner's reference video: *I filmed 20 Plants for 3653 DAYS*, Interesting as FCK — https://www.youtube.com/watch?v=QYMPB9Wkw6s
- Prusinkiewicz, Hammel & Mjolsness 1993, *Animation of Plant Development*, SIGGRAPH 93 — https://algorithmicbotany.org/papers/animdev.sig93.html
- Ijiri et al. 2008, flower opening by growth simulation, GI 2008 — https://www-ui.is.s.u-tokyo.ac.jp/~takeo/papers/ijiri_GI2008_FlowerOpening.pdf
- Codrops 2026, *Still: building a generative garden in WebGPU* — https://tympanus.net/codrops/2026/09/09/still-from-akira-to-ink-wash-building-a-generative-garden-in-webgpu/
- Tian 2022, *Plant Grow Shader* — https://tianc377.github.io/posts/PlantGrowShader
- Pirk et al. 2012, *Capturing and Animating the Morphogenesis of Polygonal Tree Models* — https://infoscience.epfl.ch/record/184129
- Bastien & Meroz 2016, nutation kinematics — https://arxiv.org/pdf/1603.00459.pdf
- Chiro Visuals ivy / fig generator (three.js, growth slider) — https://80.lv/articles/this-fully-procedural-ivy-and-fig-tree-generator-runs-in-your-browser
- achrefelouafi, *VegetationGeneratorThreeJS* (MIT, three.js ivy + banyan growth) — https://github.com/achrefelouafi/VegetationGeneratorThreeJS
