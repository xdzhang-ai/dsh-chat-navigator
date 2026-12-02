# dsh-chat-polish

对话界面优化插件（DeepSeek Harness Client 插件）。只做一个 Client 模块，不引入任何 Host 代码，也不 import 其它 Harness Client 包。

## 功能

### 1. 对话内查找（Cmd/Ctrl + F）

- 在对话界面按 `⌘F`（Windows / Linux 为 `Ctrl+F`），右上角出现查找条。
- 输入关键词后实时统计并高亮：
  - **当前命中**为强高亮（琥珀底 + 深色字）；
  - **其它命中**为弱高亮；
  - 输入框右侧显示 `当前序号/总数`，无匹配时显示 `0/0` 并变红。
- `Enter` 跳下一个，`Shift + Enter` 跳上一个，循环遍历；输入法组字中的回车（拼音候选确认）不会误触发。
- 流式回复重渲染、历史分页等导致 DOM 节点被替换时，命中池会自动按新节点重建，继续 `Enter` 仍能正确定位并滚动到可见处（不会卡住不动）。
- 再次按 `⌘F` 只把焦点还给输入框并保留上次关键词；`Esc` 或 `×` 关闭并归还焦点。
- 若打开时页面有选中文本，会自动填入查找条。
- 首个命中从「当前视口」开始，而不是每次都跳回对话开头；命中若被查找条或底部输入区遮住会自动滚动到两者之间的可见带。
- 查找范围是当前已渲染在 DOM 里的对话内容（用户消息、助手回复、工具结果）。Harness 不对聊天行做虚拟化，所以已加载的历史都在搜索范围内；尚未加载的更早历史需要先向上滚动加载。

### 2. 轮次历史浮层（悬停横杠）

- 鼠标移到右侧「历史轮次横杠」区域，向左滑出浮层，列出每一轮的用户提问（单行省略号）。
- 动画：`opacity + translateX + scale` 组合缓动进出（进场 0.16s / 0.18s，退场 0.16s），离开后延迟 140ms 收起，移回浮层（含横杠与浮层之间的 12px 过渡区）即取消收起，渐隐过程中移回也会重新展开。
- 浮层内可用鼠标滚轮浏览；在横杠本身上滚动滚轮也会驱动浮层列表滚动。浮层高度按整行（32px）对齐，不会出现半行被裁切。
- 键盘：横杠标记获得焦点时也会展开；浮层内 `↑` / `↓` 在轮次间移动焦点，`Enter` 跳转，`Esc` 关闭。
- 悬停某行高亮该行（右侧短横变长、变亮，与截图样式一致）；点击某行带动画滚动定位到该轮消息并同步选中态（已加载的轮次由插件自己平滑滚动，保留动效）。
- 浮层与横杠共用同一份轮次清单：读的是宿主横杠自己的数据（已渲染轮次 + 会话大纲里尚未加载的历史轮次），因此两边的轮次数量始终一致，长会话不会缺行。
- 点击尚未加载的轮次时走宿主自己的跳转（会自动把该轮历史分页加载进来），不会因为找不到 DOM 行而无反应。
- 打开浮层时自动高亮当前轮次（宿主活动轮次优先），并把它滚到列表可见处；尚未加载轮次显示为「第 N 轮」，文字略淡。
- 轮次少于 2 时横杠本身不存在（宿主行为），浮层也就不出现。

## 预览

| 对话内查找（暗色） | 轮次历史浮层（暗色） |
| --- | --- |
| ![](docs/screenshots/finder-dark.png) | ![](docs/screenshots/panel-dark.png) |

| 对话内查找（亮色） | 轮次历史浮层（亮色） |
| --- | --- |
| ![](docs/screenshots/finder-light.png) | ![](docs/screenshots/panel-light.png) |

## 安装

```bash
dsh plugin --profile desktop install /Users/winter/zxd/projects/dsh/plugin/dsh-chat-polish
```

安装后重启会话界面（或刷新页面）生效。卸载：

```bash
dsh plugin --profile desktop remove @local/dsh-chat-polish
```

## 目录

```
dsh-chat-polish/
├── package.json          # dsh.bundle.patch + dsh.client（platform: web）
├── cordis.patch.yml      # 插入 bundle 行 chat-polish
├── index.js              # Host 空实现（仅占位）
├── client/client.js      # 全部逻辑与样式（单文件，手写 bundle）
├── locale/{en,zh}.json   # 插件列表标题 / 描述 / 详情文档
├── docs/{DETAIL.md,DETAIL.zh.md,preview.svg}
├── icon.svg
└── README.md
```

## 实现要点

- UI 挂在 `shell.overlay`（整帧浮层，位于所有列之上、滚动容器之外），组件内部只用 React + DOM，样式全部通过 `--dsw-alias-*` 主题 token 取色，明暗主题都跟随宿主。
- 查找高亮使用 CSS Custom Highlight API（`::highlight(cp-find-active)` / `::highlight(cp-find-all)`），不修改对话 DOM。
- 轮次横杠通过 `nav` 内含 `button[data-index]` + 与 `[data-chat-flow]` 垂直重叠来定位，不依赖 CSS Module 的哈希类名；会话切换或横杠重挂载由 `MutationObserver` 自动重绑。
- 仅在浮层展开期间给横杠加 `data-cp-open` 并临时压制宿主自带的单条轮次 tooltip，收起后立即恢复（这是插件唯一一处宿主 DOM 写入，属性会随解绑移除）。
- 颜色全部走 token：浮层/查找条用 `--dsw-alias-button-floating-fill`，边框 `--dsw-alias-border-l2`，hover `--dsw-alias-interactive-bg-hover`，没有硬编码的明暗两套配色（高亮底色与阴影除外）。
- 滚动由插件逐帧驱动，按时间衰减（时间常数 130ms，一次跳转约 400–600ms 落定，与帧率无关），不用一次性 `scrollBy({behavior:'smooth'})`：流式回复、滚动锚定会把目标位置挪走，一次性平滑滚动会被打断；可见区下边界按 sticky 输入区顶部计算，命中不会停在输入区后面。
- 点击浮层里的问题统一把该轮滚到可见区顶部；查找条固定贴在窗口顶部 drag region（会话标题栏）之下并声明 `-webkit-app-region: no-drag`，否则 macOS 会把点击当成拖窗口。
- 键位监听挂在 `document` 捕获阶段，因此在输入框 / 编辑器中也能触发；查找条打开时会 `stopPropagation`，避免误触宿主快捷键。

## 更新记录

### 0.2.3
- 调整：浮层点击滚动更慢（时间衰减 130ms 时间常数，约 400–600ms 落定），并统一把目标轮次落到可见区顶部。
- 修复：查找条失焦后鼠标点不回输入框、上下箭头与 × 无响应（macOS 会话标题栏是窗口 drag region，会吞掉顶部区域的鼠标事件；查找条改为落在它下方、横杠左侧，并显式 `-webkit-app-region: no-drag`）。

### 0.2.2
- 修复：命中文字滚出可见区后画面不跟随（改为逐帧驱动滚动，并把底部 sticky 输入区排除出「可见带」；流式重渲染替换文本节点后回退到所在行继续滚动，不再半途停住）。
- 修复：点击轮次没有滑动动画（已加载轮次改由插件自身平滑滚动，未加载轮次仍委托宿主分页后定位）。

### 0.2.1
- 修复：命中文字因流式重渲染离开页面后，`Enter` 有时不再滚动（命中池失效后自动重建，滚动结束后 520ms 再校验补滚）。
- 修复：横杠与浮层的轮次数量不一致（浮层改为读取横杠自身清单，包含尚未加载的轮次）。
- 修复：点击尚未加载的轮次不跳转（改走宿主的 `onNavigate`，由宿主分页加载并定位）。
