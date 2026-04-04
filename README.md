# NodeMC nodes blocker

一个独立于 `Minecraft-TeamViewer-Web-Script` 的单用途 Tampermonkey 脚本，用于在 `map.nodemc.cc` 上屏蔽会导致卡顿的 `nodes` 扩展请求和相关 UI。

如果你需要 TeamViewRelay 的网页地图投影，请看：

- [Minecraft-TeamViewer-Web-Script](https://github.com/MC-TeamViewer/Minecraft-TeamViewer-Web-Script)
- [Minecraft-TeamViewer-Backend](https://github.com/MC-TeamViewer/Minecraft-TeamViewer-Backend)
- [Minecraft_TeamViewer](https://github.com/MC-TeamViewer/Minecraft_TeamViewer)

## 项目简介

这个脚本只做一件事：拦截 `map.nodemc.cc` 同源下的 `/nodes/*.json` 请求，并清理对应注入的 `nk-*` UI。它可以单独使用，不依赖 TeamViewRelay 后端、Mod 或网页地图脚本。

## 适用场景 / 与其他项目关系

- 适用于 `map.nodemc.cc` 上由 `nodes` 地图扩展带来的页面卡顿、反复挂载 UI、额外请求等问题。
- 和 `Minecraft-TeamViewer-Web-Script` 没有耦合关系，可以同时安装，也可以只安装 blocker 脚本。
- 它不会为地图新增任何 TeamViewRelay 功能，只负责“屏蔽问题扩展”。

## 快速开始

1. 安装 Tampermonkey。
2. 导入 `nodemc-nodes-blocker.user.js`。
3. 打开 `https://map.nodemc.cc/` 或 `http://map.nodemc.cc/`。
4. 刷新页面并观察 `nodes` 相关 UI 是否被移除。

## 安装 / 运行

当前脚本文件：

- `nodemc-nodes-blocker.user.js`

支持站点：

- `https://map.nodemc.cc/*`
- `http://map.nodemc.cc/*`

将脚本导入 Tampermonkey 后即可生效，不需要额外后端或构建步骤。

## 配置或使用说明

脚本顶部可调整运行模式：

```js
const BLOCK_MODE = 'safe';
```

可选模式：

- `safe`：默认模式。拦截 `/nodes/*.json` 请求，并清理 `nk-*` UI。
- `aggressive`：在 `safe` 基础上，额外拦截命中条件的 `setInterval` / `setTimeout` 回调，适合页面持续重挂载时使用。

脚本当前会做的事：

- 拦截同源 `/nodes/*.json` 请求，并返回伪造的成功 JSON 响应。
- 移除 `nk-ui-br`、`nk-maptypes`、`nk-territory-panel` 等节点。
- 清理页面上的 `nk-mode-*` 样式类。

脚本不会做的事：

- 不修改 TeamViewRelay 后端或 Mod 的任何行为。
- 不拦截非同源请求。
- 不为 squaremap 新增玩家投影、战局图层或配置面板。

## 常见问题

### 页面仍然出现相关 UI

- 先确认 Tampermonkey 脚本已启用。
- 若页面会反复把 `nk-*` UI 挂回来，可尝试改成 `aggressive` 模式。

### squaremap 其他图层也异常

- 这个脚本的目标是只屏蔽 `nodes` 相关内容；如果你发现其他无关图层受影响，建议先关闭 blocker 脚本做对比排查。

### 是否必须和 TeamViewRelay 一起用

- 不需要。这个脚本可以独立工作。

## 验证方式

安装后可按下面方式确认：

- `nodes/*.json` 不再从真实后端返回原始内容。
- 页面中的 `地图样式` / `意识形态` 等 `nk-*` UI 不再保留在界面上。
- squaremap 底图和其他无关覆盖层仍可正常显示。

## 已知风险

- `aggressive` 模式会拦截部分定时器逻辑，范围更大，适合在 `safe` 模式仍无法稳定清理 UI 时再启用。
- 如果目标站点未来更改了 `nodes` 路径、UI ID 或挂载方式，脚本可能需要同步更新。
