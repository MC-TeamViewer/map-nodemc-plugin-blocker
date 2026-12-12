# NodeMC 地图扩展屏蔽脚本

如果打开 `map.nodemc.cc` 时，`nodes` 扩展反复加载、地图变卡，可以用这个脚本关闭它。**「地图样式」「意识形态」等扩展面板也会一起消失。** 需要这些功能时，停用脚本并刷新页面即可恢复。

[安装脚本](https://raw.githubusercontent.com/MC-TeamViewer/map-nodemc-plugin-blocker/main/nodemc-nodes-blocker.user.js) · [查看源码](nodemc-nodes-blocker.user.js)

## 安装和确认

1. 给浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)，点击上面的「安装脚本」，在弹窗中确认安装。
2. 打开或刷新 [NodeMC 地图](https://map.nodemc.cc/)。脚本只在 `map.nodemc.cc` 的 HTTP 和 HTTPS 页面上运行，不包括 `map1.nodemc.cc`。
3. 检查扩展面板是否消失，再拖动和缩放地图，确认底图和其他图层仍正常。

## 没有生效或地图异常？

- **面板还在**：检查 Tampermonkey 是否已启用脚本，并允许它在该域名运行。刷新已打开的地图标签页。
- **其他图层也消失了**：在 Tampermonkey 中停用本脚本并刷新，对比前后效果。若确认由脚本引起，请[反馈问题](https://github.com/MC-TeamViewer/map-nodemc-plugin-blocker/issues)，附浏览器、脚本版本和受影响的图层名称。

脚本在本地拦截同源 `/nodes/*.json` 请求，清理相关界面和部分重复加载任务。站点改版后，屏蔽范围可能需要调整。

**只想看队友位置？** 请安装 [TeamViewRelay 网页地图脚本](https://github.com/MC-TeamViewer/Minecraft-TeamViewer-Web-Script)。两个脚本可以独立使用，彼此都不是必装项。
