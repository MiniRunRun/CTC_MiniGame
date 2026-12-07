# Review: 《植物生存机制解释》 (Virtual Garden — Plant System) — 哪些可以采用

Reviewed 2026-12-06 against (1) what the Flower Builder already is and (2) a short research pass. Status:
**proposal** — nothing here is built yet. The owner decides; decisions then go to DECISIONS.md.

## 一句话结论

PDF 是一个完整的"生态模拟"设计(环境 → 形态 → 生理 → 生长 → 繁殖)。我们现在是"玩家设计一朵花"的 3D 工具。
两者能接上:**玩家设计的是植物的"基因"(形态 + 少量性状),花园的环境决定它怎么长、能不能活。**
建议分三档:**马上能用**(补我们空着的 Growing State 和风) / **花园阶段再做**(简化的水分-能量循环) /
**先不做**(土壤三层、遗传进化、竞争等)。

> 先要你拍板的一个方向问题:PDF 的原则是"用户只控制环境，不控制植物"(Control the Environment, Not the
> Life),而我们现在是玩家亲手设计每一部分。建议两者都要:**造花时是设计者，种下后只能调环境。**

## A. 马上可以采用(和现有代码直接对接)

| PDF 内容 | 怎么接到我们的项目 | 理由 |
|---|---|---|
| **09 Growth Stages 生长阶段** + **Organ Growth Rules** | 填上每个部件空着的 **Growing State 生长状态**:一个"阶段"滑块 Seed → Seedling → Vegetative → Bud → Flowering → Senescence → Dry,每个器官**分别**长(茎先长高，叶先少后多，花蕾 → 开放 → 凋谢),不是整体放大 | 正好是我们 PartSpec 预留的一层;PDF 明确说"不是等比例放大",这和我们按部件生成几何的结构完全一致 |
| **11 Visual Feedback 视觉反馈** | 两个状态滑块 **Hydration 水分**、**Health 健康** 驱动形态和材质:缺水 → 叶片下垂/卷曲(改 curvature、angle);干旱 → 变褐、边缘干枯(Color ramp 往褐色偏、Pattern Holes/Cracks);衰老 → 花瓣褪色(Fade)、下垂 | 我们已有的弯曲、颜色、Cracks、Holes、Fade 都能直接复用，成本低、效果直观 |
| **F. Wind Mechanics 风力** | 把 Sway 的"幅度"换成:全局 **Wind 风** × 每个部件算出的**柔度**(茎高、粗细、花重、叶面积)→ 每株花摆得不一样;风太大 → 弯折(之后) | PDF 的要求是"不能所有植物播放同一个风动画"。实时图形的做法正是每个分支一个刚度值，在顶点着色器里算(GPU Gems 3 / Habel 2009 的阻尼振子),和我们现在的 animation.ts 是同一种做法 |
| **03 形态词汇**(补选项) | 叶:+ Needle 针叶、Succulent 肉质(厚)、Compound 复叶;叶序:+ Rosette 莲座/Basal 基生;花型:+ Bell 钟状、Tubular 管状、Cup 杯状;花序:+ Raceme 总状、Umbel 伞形 | 多数只是新的轮廓 / 排列参数，现有 blade、lathe、layout 都能做;Bell/Tubular 用花蕾的 lathe 即可 |

## B. 花园阶段再做(要简化)

| PDF 内容 | 建议的简化版 |
|---|---|
| **02 Global Controls**:Sunlight / Irrigation / Wind 0–100 | 保留，正好三个滑块。温度等固定(PDF 自己也这么建议) |
| **04 Requirements**:Min / Optimum / Max | 保留，这是最好的部分:每株花对阳光、水、风各一条"舒适曲线",离 Optimum 越远压力越大 |
| **06 生理**:光合 P = A×L×H×E、吸水、蒸腾、水分平衡、能量平衡 | 只留**两个资源条:Water 水、Energy 能量**。光合和蒸腾共用气孔，缺水时一起下降(研究也这样建模)。公式用相对数，不追求真实单位 |
| **05 结构决定功能** | 由玩家造的形态**自动算出**性状:叶面积 → 光合 & 失水;叶厚/肉质 → 储水;茎粗 → 抗风;花多花大 → 能量消耗。玩家能看到"你的花是耐旱型 / 喜阳型"(13 生存策略作为**标签**,不是物种) |
| **08 动态状态**:压力随时间累积 | 保留"压力慢慢累积，不会一调就死"——对玩家体验很重要 |
| **09 Resource Allocation** 表 | 当作游戏调参用的表，别当真实数据(见下方研究) |
| **10 表型可塑性** | 只做最直观的两条:缺光 → 茎变细长;缺水 → 叶变小、少开花。基础形态不变(PDF 原话:不会从宽叶变针叶) |

## C. 先不做 / 大幅推迟

- **07 三层土壤**(渗透、排水、土壤氧气)、**根系竞争**:看不见、难调参;一个"土壤湿度"数值就够。
- **14 繁殖、种子传播、遗传、变异、自然选择**:这是一整个新游戏;第一版最多做"成熟后结籽，可再种一株"。
- **15 植物之间的竞争 / 遮阴 / 挡风**:要先有多株花的花园布局;遮阴以后可以用简单的高度比较代替光线追踪。
- **根系 Root 模块**:目前地面以下看不到。要做的话先当"性状"(深/浅、耐涝),不建模型;或以后做一个"剖面视图"。
- **攀援 Climbing、孢子、营养繁殖、匍匐茎**:需要支撑物或多株系统，往后放。
- **PDF 的 MVP 表**(11 个系统)对一个小游戏太大。建议的 MVP:Growing State + 风 + 三个环境滑块 + Water/Energy/Health
  三个状态 + 视觉反馈。

## 研究核对(PDF 说法 vs 资料)

- **光合和蒸腾共用气孔** —— 正确，功能-结构植物模型(FSPM)正是把两者连在一起算
  ([PMC7489072](https://pmc.ncbi.nlm.nih.gov/articles/PMC7489072), [PMC7489068](https://pmc.ncbi.nlm.nih.gov/articles/PMC7489068))。
  有研究发现缺水时，水对生长的影响约是光照的 10 倍 → **游戏里 Irrigation 应该比 Sunlight 影响更大**。
- **"形态 ≠ 环境需求"**(PDF 05 的重要原则)—— 有支持:一项研究中约 60% 的性状对干旱和遮阴是**各自独立**反应的
  ([PMC4383566](https://pmc.ncbi.nlm.nih.gov/articles/PMC4383566))。所以保留形态和生理两套属性是对的。
- **资源分配表(缺水 → 根 55%)** —— 只能当游戏参数:有研究发现缺养分比干旱更会让植物把碳分给根，干旱时根反而减少
  ([Weigel et al. 2025](https://epub.uni-bayreuth.de/id/eprint/8564/1/2025%20Weigel_et_Muffler%20et%20al%20-%20Root%20and%20Shoot%20Traits%20and%20Global%20Change%20Plant_and_Soil.pdf))。
  Grime 的理论则认为竞争型植物的根冠比变化快
  ([Grime & Mackey](https://tzin.bgu.ac.il/desert_ecology/Novoplansky/Plasticity%202003-4/Grime%20and%20Mackey.pdf))。
- **简化建议:叶经济谱 Leaf Economics Spectrum** —— 全球性状数据(TRY 约 100 万条记录)显示植物主要沿两条轴变化:
  **大小**,和**"快 ↔ 慢"**(薄叶、长得快、寿命短 ↔ 厚叶、长得慢、耐久)
  ([Global Spectrum dataset](https://www.doi.org/10.1038/s41597-022-01774-9), [PMC9729214](https://pmc.ncbi.nlm.nih.gov/articles/PMC9729214))。
  可以用**一个"快 / 慢"滑块**代替 PDF 里十几个生理参数。研究也显示生长型在性状空间里是**重叠的**,不是分离的类别
  → 生存策略做成标签，而不是物种分类，和 PDF 一致。
- **TRY 数据库** —— 要申请数据、按真实物种组织，不适合直接拿来当游戏数值;用 PDF 的 0–100 相对值即可。
- **风** —— PDF 的 F = ½ρCdAv² 方向对;实时动画的标准做法是每个分支一个刚度、阻尼振子、在顶点着色器里算
  ([GPU Gems 3 ch.6](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees),
  [Habel et al. 2009](https://www.cg.tuwien.ac.at/research/publications/2009/Habel_09_PGT/Habel_09_PGT-draft.pdf),
  [GPU Gems 3 ch.16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html))。
- **用游戏教植物水分-糖分平衡** 有先例(课堂游戏 [The Plant Game](https://webpages.charlotte.edu/~jweller2/pages/SummerCamp2012/SummerCamp2012_Presentations/11June_ThePlantGame.pdf)),
  但没有找到把完整 FSPM 做进游戏的例子 → 简化是必要的，不是偷懒。

## 建议的下一步(按顺序)

1. **Growing State**:阶段滑块 + 各器官分别生长 + 凋谢(A 档第 1、2 行)。
2. **Wind**:全局风 + 按形态算柔度(A 档第 3 行)。
3. **Plant Profile 植物档案**:由形态自动算出的性状和"生存策略"标签(B 档)。
4. 之后才是带三个环境滑块的花园模拟。
