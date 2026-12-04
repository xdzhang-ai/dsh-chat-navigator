# dsh-chat-navigator

![dsh-chat-navigator](docs/promo-dark.png)

DeepSeek Harness 对话界面的两个导航能力：**`⌘F` 全文查找**，以及**悬停右侧横杠弹出的轮次浮层**（快速跳到任意一轮提问）。纯 Client 插件，不引入 Host 代码，也不依赖其它 Harness Client 包。

## 功能

### 对话内查找（`⌘F` / `Ctrl+F`）

- 输入即高亮：当前命中强高亮，其余弱高亮，右侧显示 `当前序号/总数`。
- `Enter` 下一个、`Shift+Enter` 上一个，循环遍历；拼音等输入法组字中的回车不会误触。
- 第一个命中从**当前视口**开始找；命中被查找条或底部输入区挡住时，自动滚到两者之间的可见带。
- 流式输出、历史分页替换 DOM 后，命中池自动重建，继续回车仍落在正确位置。
- 翻到最后再回车会「回卷」到第一条：自动加载更早的历史直到首轮（期间计数旁显示转圈），不会停在中间某一轮。
- 再次 `⌘F` 找回上次的关键词；`Esc` 或 `×` 关闭。

### 轮次历史浮层（悬停横杠）

- 鼠标移到右侧轮次横杠，浮层滑出并列出每一轮的用户提问；滚轮可翻，点击平滑跳到该轮。
- 键盘：横杠聚焦即展开，浮层内 `↑`/`↓` 换行、`Enter` 跳转、`Esc` 关闭。
- 轮次清单与原生横杠同源（含尚未加载的历史轮次），两边数量始终一致；未加载轮次显示「第 N 轮」，点击后由宿主分页加载再落地。
- 跳转途中，横条与浮层的选中态一直钉在目标轮次，不会上下乱跳；读者自己滚动后立即交还宿主。

## 快捷键

| 操作 | 键 |
| --- | --- |
| 打开/聚焦查找条 | `⌘F` / `Ctrl+F` |
| 下一个 / 上一个命中 | `Enter` / `Shift+Enter` |
| 关闭查找条 | `Esc` 或 `×` |
| 浮层内移动 / 跳转 / 关闭 | `↑` `↓` / `Enter` / `Esc` |

## 预览

| 对话内查找（暗色） | 轮次历史浮层（暗色） |
| --- | --- |
| ![](docs/screenshots/finder-dark.png) | ![](docs/screenshots/panel-dark.png) |

| 对话内查找（亮色） | 轮次历史浮层（亮色） |
| --- | --- |
| ![](docs/screenshots/finder-light.png) | ![](docs/screenshots/panel-light.png) |

## 安装

在插件市场（[dsh-market](https://github.com/dsh-market/dsh-market)）搜「对话导航」一键安装，或直接：

```bash
dsh plugin --profile desktop add github:xdzhang-ai/dsh-chat-navigator#v0.3.1
```

安装后重启会话界面（或刷新页面）生效。卸载：

```bash
dsh plugin --profile desktop remove dsh-chat-navigator
```

## 目录

```
dsh-chat-navigator/
├── package.json          # dsh.bundle.patch + dsh.client（platform: web）
├── cordis.patch.yml      # 插入 bundle 行 chat-navigator
├── index.js              # Host 空实现（仅占位）
├── client/client.js      # 全部逻辑与样式（单文件，手写 bundle）
├── locale/{en,zh}.json   # 插件列表标题 / 描述 / 详情文档
├── docs/{DETAIL.md,DETAIL.zh.md,preview.svg,promo-*,screenshots}
├── screenshots.json      # 市场详情页截图清单（1-8 张）
├── assets/{icon-180,icon-512}.png   # 市场卡片图标
├── icon.svg
└── README.md
```
