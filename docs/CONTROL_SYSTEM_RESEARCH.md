# Digital Garden — Control System: research (2026-12-09)

> **Update (same day):** the owner chose a simpler version first. Global Sun / Water / Wind shape the plants
> (50 = as designed); Sun and Wind each have a free direction dial. Flowers turn to the sun, stems bend toward
> it and downwind. See DECISIONS.md, "Sun, Water and Wind shape the plants". The rest of this document is the
> research on the full spec.

The owner's spec "Digital Garden — Control System" was checked against today's engine:
- plant/growth.ts, plant/layout.ts, plant/environment.ts;
- garden/gardenStore.ts, play/gardenSave.ts;
- scene/gardenBatch.ts, scene/stemRings.ts, and the PlantDriver in scene/Plant.tsx.

Question: is this approach good? If yes, what is the best way to build it? If not, what instead?

## 一句话结论

**方向是好的，而且和现在的引擎很合得来**，但要改三件事再动手：

1. **先做"时间 + 事件"的底层，再做环境。** 规格把 Growth History 放在 P2，Timeline Scrubbing 和 Undo/Redo
   放在 P3。这三样其实都由同一件事决定：环境的改变怎么存。
   - 如果 P0 把环境做成"当前值"（拖动滑杆就改掉旧值），到 P2、P3 就得推倒重来。
   - 应该从 P0 起就把每次改动存成带日期的事件，花园在第 t 天的样子 = 按事件算出来。
2. **环境只能通过"每棵花的数字"起作用，不能改零件的网格。**
   - 现在同一种花的花瓣、叶子共用一份网格（B），整个花园按种类合批绘制（C）。花长大时只改数字（PlantDriver），
     茎也在着色器里画（D）。
   - 如果阳光、水改的是网格本身（比如叶片厚度要给每棵花重建叶片网格），共用就失效，内存会按棵数翻倍。
   - 所以每个环境效果都要落到三类东西之一：
     - 位置、缩放、角度、时间（layout / assemble，本来就是每棵花各算各的）；
     - 茎的圈数据（D 已经是每棵花一张小贴图）；
     - 批次里每棵花的一行着色器数据（C 已经有）。
   - 规格里只有两项做不到，要换个说法：
     - "叶片厚度"：叶子是薄片，没有厚度。建议改成叶子的饱满度（挺直还是下垂、卷曲）加大小；
     - "花瓣体积"：建议改成花瓣的杯状程度，放进每棵花那一行着色器数据。
3. **"移除强制枯萎和死亡"需要你定范围。**
   - 环境不再让花早死：同意，这是方案的核心。
   - 但如果连自然衰老也去掉：
     - 花园会一直长满到 150 棵上限，只能靠 Clean 清掉；
     - 之前做的变黄、飘散、消散都不会再出现；
     - 延时摄影的节奏（lapsePace）也要改。
   - 建议：环境不杀花；自然衰老保留，作为花园的一个开关（一年生 / 多年生）。

## 1. 逐条对照 Spec vs engine

| Spec | 现在 | 难度 | 怎么做（不破坏共用网格） |
|---|---|---|---|
| Global Sun/Water/Wind 0–100、默认 50、Reset | 已有 3 个滑杆（默认 65/50/30），只决定寿命；Wind 还驱动摆动 | 低 | 滑杆改成事件；加 Reset 和 Wind Direction |
| Sun → 花瓣大小、开放程度、叶片大小、饱和度 | 无 | 中 | 大小 = 每份的缩放（assemble 矩阵）；开放 = 已有的 open/bloom；饱和度 = 每棵花一行着色器数据 |
| Water → 茎粗、叶厚、花瓣体积、生长速度 | 无 | 中 | 茎粗 = 茎圈半径（D）；叶厚 → 饱满度 + 大小；花瓣体积 → 杯状程度（每棵花数据）；速度 = 生理年龄（见 §3） |
| Wind → 茎弯曲、分枝方向、叶角、摆幅 | 摆幅已有（按种类） | 中 | 弯曲、分枝、叶角在 layout 里按每棵花的风算；摆幅和风向用整个花园的风场贴图，在顶点着色器里按世界坐标采样 |
| Local brushes（Sun/Water/Wind，Size/Strength/Falloff/Add/Subtract，先刷后种或先种后刷） | 无 | 中 | 环境场 = 花园空间里的网格（64×64，每格 12.5 cm），刷子写网格，每棵花在自己的位置采样 |
| Individual（Scale/Rotation/Growth/Direction/Env/Freeze/Resume/Prune/Regrow） | Scale、Rotation 已经存在每棵花上（播种时随机） | 中–高 | 每棵花加上自己的偏移；Freeze = 生长速度 0 的事件；Prune 见 §4 |
| Sensitivities per kind | 无（有按科属的需求 needs） | 低 | 默认值从科属（taxonomy）推出来，在 Species 面板里可改 |
| Effective = Global + Local + Individual | 无 | 低 | 一个函数 |
| Growth History（已长成的保持，环境影响之后长的） | 生长是"天数 → 样子"的纯函数 | 中 | 每个器官按它出生那天的环境定形（§3）；仍然是纯函数，拖时间轴不受影响 |
| Controlled randomness | 器官随机数按种类固定：同种每棵花一样，只有朝向、大小不同 | 低 | 每棵花加一个 seed，混进 hash01；存档后刷新不变 |
| Time controls：Play/Pause/Speed/Scrub | 都有 | 低 | 加 Step、时间轴上的事件标记 |
| 拖时间轴恢复场景状态 | 植物可以（纯函数），环境不行 | 中 | 由事件日志算出（§3） |
| Undo/Redo | 花园没有 | 中 | 事件日志的插入、删除本身就能撤销 |
| Save/Restore 完整状态 | 有（localStorage：种类、植株、日期、环境） | 低 | 加事件日志；笔画很省空间 |
| 不每帧重建整棵植物 | 已做到（PlantDriver、D、共用网格） | — | 保持"环境只改数字" |
| 支持大量植物 | 上限 150；每更新一棵 0.26 ms | — | 每棵花多出的环境计算在 layout 里，预计每次 +0.05–0.1 ms |

## 2. 规格里值得改的地方

- **三个"速度"容易混：** Water 改生长速度，单株有 Growth Rate，时间轴还有 Growth Speed。建议明确分开：
  - 时间轴的 Speed 只是播放速度；
  - Water 和单株 Growth Rate 相乘，决定这棵花自己长得多快。
- **Prune 指定某根枝条、某片叶、某朵花：**
  - 在合批绘制里精确点选单个器官又贵又难；
  - 规格的 UI 写的是 "Prune: Size"，这本来就是刷子。
  - 建议做成屏幕空间的修剪刷：刷到的器官（离镜头最近的那个）被剪掉。
  - Regrow 定义为"被剪的节点过一段时间再长出来"，比如顶端剪掉后，侧芽长出来。
- **刷环境时要看得见环境：**
  - 规格没写怎么显示。用环境刷时，地面上应该叠一层环境场：阳光暖色、水蓝色、风用小箭头。
  - 否则先刷后种的时候，看不到刷在哪里。
- **在过去的时间点编辑：** 拖回第 50 天，刷了水，那第 60 天以后原来的事件怎么办？要你定：
  - 保留，并按新环境重算（纯函数模型天然支持，推荐）；
  - 删掉，像视频剪辑一样从这里分叉。
- **Scene Light 和 Global Sun 分开：** 规格已经这样写了，同意。现在灯光的亮度还跟着 env.sun 走
  （GardenView 的 `sun`），要断开。

## 3. 最好的实现方式：事件日志 + 纯函数生长

现在的生长已经是纯函数：`layout(kind, day)`。拖时间轴、跳天数都不用存状态，这正是它快、而且能随意拖动的原因。
新系统应该保住这一点：

```
花园文档 = { kinds, plants: [{ id, kind, x, z, seed, sowDay }], events: [{ day, type, … }] }
事件:     env.global   { sun | water | wind | windDir, value }
          env.stroke   { field: sun | water | wind, x, z, r, strength, falloff, mode, dir }
          plant.set    { ids, scale | rot | rate | dir | sun | water | wind, value }
          plant.freeze / plant.resume { ids }
          plant.prune  { id, organs: [organ id…] }
          sow / remove
```

由事件算出来（缓存，增量更新）：

- **环境场：** 第 t 天的网格，等于把 t 以前的笔画重放一遍。每 N 笔存一个快照，拖时间轴时从最近的快照开始放。
- **每棵花的环境时间线：** 分段常数，每一段是（起始日, sun, water, wind, dir）。
  - 只有影响到这棵花的事件才会加一段：全局改动、刷到它位置的笔画、对它的单独编辑。
- **生理年龄：** A(t) = ∫ rate(t) dt，rate 由水分、单株 Growth Rate、Freeze 决定。
  - growth.ts 现在用 `day` 的地方改用 A(day)；Freeze 就是 rate = 0。
- **器官定形（Growth History）：** growth.ts 已经算出每个器官的出生日（bornAt、plastochron）。
  - 那一天的环境 × 这种花的敏感度，决定这个器官的形态数字：花瓣大小、叶长、叶角、这一节茎的弯曲和粗细。
  - 之后环境再变，已长成的器官不变；新长的按新的环境。
  - 摆动、开合、饱和度这类"动态"的读当前这天的环境。

结果是：同样的事件，不管刷新页面还是拖到哪一天，都算出同样的花园。操作顺序不同，花园就不同
（规格 §5 要的效果）。撤销、重做只是改事件日志。

### 渲染：保持"只改数字"

- **layout / assemble（每棵花各算一遍，已经由 PlantDriver 在不重渲染的情况下更新）：**
  器官大小、角度、茎曲线、分枝方向都在这里。
- **茎的圈数据（D）：** 每一节茎的粗细、弯曲。
- **批次里每棵花的一行着色器数据（C）：** 现在每棵花占 5 个像素（矩阵、时钟、消散）。再加 1–2 个像素放
  饱和度、花瓣杯状、单株风偏移。
- **风场贴图（新，整个花园一张）：** 顶点着色器按世界坐标采样，得到摆动的幅度和方向。风刷一画，范围内的花
  立刻跟着摆，不需要重新排布任何植株。

## 4. 推荐顺序（替换规格的 P0–P3）

| 步 | 内容 | 为什么在这里 |
|---|---|---|
| 1 | 事件日志 + 每棵花一个 seed + 环境不再杀花 + 存档迁移 | 后面每一步都建在它上面 |
| 2 | 响应模型：每种花的敏感度、形态数字；Global 滑杆 + Reset + 风向 | 规格的 P0，先只用全局环境 |
| 3 | Growth History：按器官出生日的环境定形；生理年龄、Freeze | 底层是对的，所以这一步不贵 |
| 4 | 环境场 + 三种刷子 + 地面显示；Select 面板里的单株控制 | 规格的 P1 |
| 5 | 修剪刷 + Regrow；时间轴事件标记、Step；Undo/Redo | 规格的 P3 |

每一步都可以单独上线，也都能拖时间轴、能存档。

## 5. 如果不要完整的生长历史：两个更简单的替代

- **A. 实时形态：** 所有形态都读当前环境，不记录历史。
  - 好处：最简单。
  - 坏处：操作顺序不起作用，规格 §5 的效果没有了。环境一变，整个花园所有花同时变形。
- **B. 播种时定形：** 每棵花只按自己播种那天的环境定形。
  - 好处：便宜。花和花之间先后有别。
  - 坏处：一棵花一生之内不受环境影响，刷子对已经种下的花只能改动态属性。

推荐还是 §3 的"按器官出生日定形"。在纯函数生长上，它只比 B 多了每个器官查一次环境时间线，代价很小，
效果完全符合规格。

## 6. 参考

- Měch & Prusinkiewicz 1996, *Visual models of plants interacting with their environment* (open L-systems):
  plants read the environment at the point where each module is produced. This is the same idea as
  "organs take their shape at birth".
- Palubicki et al. 2009, *Self-organizing tree models for image synthesis*: light and space steer where
  branches grow. This is the basis for "wind / sun steers branch direction".
- Event sourcing / command log (standard approach for undo, redo and timelines in editors): state = replay
  of events. It fits a growth model that is already a pure function of time.

## 7. 需要 owner 决定

1. 死亡：只去掉"环境造成的早死"，还是连自然衰老也去掉（花永远不死）？
2. 拖回过去再编辑：之后的事件保留（按新环境重算），还是删掉（分叉）？
3. "叶片厚度、花瓣体积"改成"叶片饱满度、花瓣杯状"，可以吗？
4. 修剪做成刷子（推荐），还是要精确点选单个器官？
