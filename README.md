## 衣序 · E-Suite Studio

**天气感知 AI 穿搭 · 衣橱 CFO 与资产管理系统**  - 把个人衣橱当成一笔可折旧、可回本、可优化的资产组合来管理。

E-Suite Studio 结合城市天气、出行场合、体型合身与多模态 AI，提供每日穿搭决策；同时用工程经济学动态折旧模型生成衣橱 CFO 报告，追踪日均成本、单次成本 CPW、回本曲线、生命周期、闲置资产与转售回血闭环。

<img width="2922" height="1562" alt="image" src="https://github.com/user-attachments/assets/ca6ab156-f160-476d-9be7-e3f85047bd27" />

## 核心功能

**1. 天气感知 AI 智能穿搭**

城市实时天气、体感温度与未来 24 小时预报;
场景模式：日常 / 通勤 / 约会 / 出游 / 晚宴;
六维透明加权评分：天气 25 · 场合 20 · 配色 20 · 风格 20 · 层次 10 · 合身 5;
体型快照合身过滤，自动排除不合身、清洗中与已停用单品;
Qwen3-VL 衣物识别 + Qwen-Image 平铺整理与上身试穿 + Qwen-Plus 决策解读（公开演示版）
“一衣多穿”五场景搭配方案

**AI每日穿搭界面截图**

<img width="2956" height="1566" alt="image" src="https://github.com/user-attachments/assets/98ea1ffc-43f4-450e-96db-8f132a24c0ae" />

**2. 衣橱 CFO 与资产管理**

按品类动态折旧模型（1–5 年寿命）;
日均衣橱成本、平均单次成本 CPW、环比趋势;
平方根刻度回本曲线与近期/长期目标;
四象限资产诊断：闲置刺客 / 重金战袍 / 凑数款 / 衣橱主力;
生命周期分期：初遇期 / 陪伴期 / 充分利用期 / 高效利用期;
月度穿着热力图与按城市气候过滤的当季利用率;
供需缺口诊断、智能补购推荐、孤岛单品识别;
资产变现 / 转卖文案与决策闭环

**衣橱 CFO 报告界面截图**

<img width="2938" height="1562" alt="image" src="https://github.com/user-attachments/assets/a858bf6e-b663-4a9c-bb7a-4bd18c49ac1a" />

<img width="2464" height="1348" alt="image" src="https://github.com/user-attachments/assets/320f6a08-ad98-45ff-b105-5fc51f82710d" />

<img width="2512" height="1472" alt="image" src="https://github.com/user-attachments/assets/e37cad7e-6025-4c56-81f1-f10e9f7a7238" />


**3. 我的衣柜与穿搭日历**

体型快照、合身判定与不合身隔离;
AI 自动平铺与多标签画像;
每日穿搭打卡，自动反哺单品 CPW 与衣橱报告;

**穿搭日历界面截图**

<img width="2900" height="1298" alt="image" src="https://github.com/user-attachments/assets/6db15f37-e7de-42e4-a72c-59a219051881" />


**我的衣柜界面截图**

<img width="2928" height="1548" alt="image" src="https://github.com/user-attachments/assets/5254cc0d-36be-4169-9e70-f403e891bc5a" />

## 数据与边界

预置 37 件衣物、合计 ¥31,803 和 347 天模拟穿搭（2026 年 1 月 1 日至 12 月 13 日）。价格、日期与穿搭用于演示，非实际账单。单品 CPW 为买入价除以累计穿着次数，未穿过的单品不计算 CPW。日均折旧按持有期与预计寿命摊销。

公开版保留浏览器端搭配计算、日历、资产报告及天气查询。在线演示支持 AI 平铺整理、标签识别、上身试穿、穿搭解读、自我搭配、焕新搭配和衣橱建议。预设搭配可以复用生成图。上传单品的平铺图与试穿图直接返回浏览器，不存入公共图库。调用图像功能时图片会经由服务端发送至百炼，请仅使用非敏感演示素材。个人数据库、OSS 凭证、API 密钥与个人照片不包含在仓库中。天气查询需联网。重置演示会清除当前浏览器的试用修改。

## AI 操作与额度

在「我的衣柜」新增衣物，上传图片，点击「AI 平铺整理」，再点击「AI 识别衣物标签」，核对结果后保存。文字推理默认使用 Qwen-Plus，图像识别使用 Qwen3-VL，生成使用 Qwen-Image。

单进程每日默认额度（北京时间，按发起次数统计）

- 预设搭配新试穿 10 次（`TRIAL_DAILY_LIMIT`）
- 上传图片的平铺与自定义试穿共 10 次（`TRIAL_UPLOAD_LIMIT`）
- 标签识别 60 次（`TRIAL_TAG_LIMIT`）
- 文字建议和评分 100 次（`TRIAL_TEXT_LIMIT`）

## 本地启动

使用 Node.js 20 或更高版本。首次运行前执行 `npm ci`。如需在线生成，须由部署者在服务端环境变量中配置 `BAILIAN_API_KEY` 或 `DASHSCOPE_API_KEY`，标签识别还需要配置 `BAILIAN_WORKSPACE_ID`。模型调用可能产生费用。可用 `TRIAL_DAILY_LIMIT` 修改单进程的每日上限。请勿将凭证写入前端或提交到仓库。未配置密钥时，仍可查看内置的匹配试穿图。

```sh
npm start
```

访问 http://127.0.0.1:4197/ 。运行 `npm test` 执行测试。

- `frontend/` 页面、浏览器存储和报表交互
- `packages/domain/` 搭配规则与计算
- `data/demo/` 和 `assets/demo/` 演示数据与素材
- `server.mjs` 静态资源白名单和天气服务
