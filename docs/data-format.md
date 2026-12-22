# 线路网络数据结构规范 (v1.0)

Metro Line Editor 使用结构化 JSON 存储地铁线路网络，便于版本控制、脚本处理与跨工具共享。编辑器同时向后兼容早期 `0.1` 草案格式。

## 顶层结构

```json
{
  "version": "1.0",
  "name": "示例城市地铁",
  "stations": [
    {
      "id": "st-1",
      "name": "西站",
      "x": 180,
      "y": 360,
      "labelPos": "bottom"
    }
  ],
  "lines": [
    {
      "id": "line-1",
      "name": "1号线",
      "color": "#e53935",
      "width": 7,
      "loop": false,
      "dashed": false,
      "stationIds": ["st-1"]
    }
  ]
}
```

## 字段说明

### 顶层字段
| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `version` | `string` | 否 | 数据格式版本，当前为 `"1.0"` |
| `name` | `string` | 否 | 地铁网络名称 |
| `stations` | `Station[]` | 是 | 站点列表 |
| `lines` | `Line[]` | 是 | 线路列表 |

### `stations`（站点对象）
| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` | 是 | 站点唯一标识 |
| `name` | `string` | 是 | 站点显示名称 |
| `x` | `number` | 是 | 画布横向坐标 |
| `y` | `number` | 是 | 画布纵向坐标 |
| `labelPos` | `string` | 否 | 标签位置，可选：`top` / `bottom` / `left` / `right` / `top-left` / `top-right` / `bottom-left` / `bottom-right`，默认 `right` |

> 换乘站（被 ≥ 2 条线路引用）由编辑器根据拓扑关系自动计算并渲染双环标识，无需手动维护。

### `lines`（线路对象）
| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` | 是 | 线路唯一标识 |
| `name` | `string` | 是 | 线路名称 |
| `color` | `string` | 否 | 十六进制颜色值（如 `#e53935`） |
| `width` | `number` | 否 | 线宽（4–12，默认 `7`） |
| `loop` | `boolean` | 否 | 是否闭合成环线（默认 `false`） |
| `dashed` | `boolean` | 否 | 是否虚线显示，适合表示规划中/建设中线路（默认 `false`） |
| `hidden` | `boolean` | 否 | 是否在画布上隐藏（默认 `false`） |
| `stationIds` | `string[]` | 是 | 按顺序连接的站点 `id` 列表 |
