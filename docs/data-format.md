# 线路网络数据结构草案 (v0.1)

Metro Line Editor 使用结构化 JSON 存储地铁线路网络，便于版本控制、脚本处理与跨工具共享。

## 顶层结构

```json
{
  "version": "0.1",
  "name": "示例城市地铁",
  "stations": [
    {
      "id": "st-1",
      "name": "中心站",
      "x": 360,
      "y": 240
    }
  ],
  "lines": [
    {
      "id": "line-1",
      "name": "1号线",
      "color": "#e53935",
      "stationIds": ["st-1"]
    }
  ]
}
```

## 字段说明

### `stations`（站点列表）
| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `string` | 站点唯一标识 |
| `name` | `string` | 站点显示名称 |
| `x` | `number` | 画布横向坐标 |
| `y` | `number` | 画布纵向坐标 |

### `lines`（线路列表）
| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `string` | 线路唯一标识 |
| `name` | `string` | 线路名称 |
| `color` | `string` | 十六进制颜色值（如 `#e53935`） |
| `stationIds` | `string[]` | 按顺序连接的站点 `id` 列表 |

## 未来扩展方向

- 支持区间样式（地下/高架、建设中/规划中）
- 支持站点标签方向与换乘站分组
- 支持导出为标准 SVG / GeoJSON
