# 🏪 Microsoft Edge 扩展商店（Edge Add-ons）免费上架保姆级手册

> **费用说明**：面向 Edge 扩展开发者的 Microsoft Partner Center 账号注册、上架、审核与版本更新**全部 100% 免费（\$0）**，无需外币信用卡，国内直连可用。

---

## 一、 注册免费微软扩展开发者账号（约 5 分钟）

1. 打开微软合作伙伴中心 Edge 扩展入口：https://partner.microsoft.com/dashboard/microsoftedge
2. 使用你日常登录 Edge 的 **微软个人账号（Microsoft Account）** 登录。
3. 首次进入按提示完善开发者资料：
   - **账户类型**：选 `个人（Individual）`
   - **发布者显示名称（Publisher Display Name）**：填 `我一枪不开 (l1hang)` 或 `l1hang`
   - **联系邮箱**：填你的常用邮箱（用于接收微软审核通知）
   - 勾选同意协议 → 完成注册（全程无需绑卡、无需付费）。

---

## 二、 准备上传包与素材（已全部就绪）

| 所需材料 | 本项目对应路径 | 说明 |
| :--- | :--- | :--- |
| **扩展 ZIP 包** | `dist/job-radar-copilot-0.3.2-chrome.zip` | 执行 `npm run zip` 生成，内置 `zh_CN/en` 多语言并已收窄 `host_permissions` |
| **商店 Logo（300×300）** | 可直接放大或用 `public/icon/128.png` 导出一份 300×300 PNG | 微软要求 300×300 PNG（无透明圆角过大裁切） |
| **功能截图（至少 1 张，1280×800）** | 建议截取你在 Edge 左侧打开 Boss直聘 + 右侧打开本插件（亮色/暗夜各 1 张） | **注意截图中打码或用脱敏示例简历，勿暴露真实手机号** |

---

## 三、 提交新扩展表单：现成可复制文案

在 Partner Center 点击 **「创建新扩展（Create new extension）」**，按下面 4 步直接复制粘贴：

### 1. 上传软件包（Packages）
- 上传 `dist/job-radar-copilot-0.3.2-chrome.zip`，系统会自动解析出 `manifest.json`（版本 `0.3.2`）。

### 2. 属性（Properties）
- **类别（Category）**：`Productivity（效率工具）`
- **隐私政策 URL（Privacy policy URL）**：可直接填写本仓库的隐私声明锚点链接：
  `https://github.com/l1hang/job-radar-copilot#-%E9%9A%90%E7%A7%81%E4%B8%8E%E5%90%88%E8%A7%84%E5%A3%B0%E6%98%8E`
- **网站 URL**：`https://github.com/l1hang/job-radar-copilot`

### 3. 商店列表详情（Store listings · 简体中文）
- **扩展名**：`Job Radar Copilot · AI 求职雷达`
- **简短描述（Short description）**：
  > 100% 合规零封号风险的 AI 求职决策侧边栏：整页岗位避坑预筛、AI 简历匹配评分、定制招呼语生成与被动感知本机求职漏斗。
- **详细描述（Description）**：
  ```text
  Job Radar Copilot 是一款专为求职者打造的 Microsoft Edge 侧边栏 AI 决策助手（Human-in-the-Loop）。
  我们坚决不做任何自动点击、批量群发或模拟操作，100% 尊重平台规则与账号安全，只帮你自动化处理最耗时的「岗位筛选、避坑分析、招呼语撰写与投递漏斗管理」：

  核心功能：
  1. 整页列表雷达：在 Boss直聘 / 猎聘 / 拉勾 浏览岗位时，纯只读扫描当前页可见岗位，自动过滤外包预警与低薪岗，支持 1 次请求 AI 批量初筛与原页平滑高亮定位。
  2. 本地 0ms 避坑引擎：内置外包公司黑名单、驻场/OD 边界防误伤、HR 活跃度分级、薪资底线校验与个人核心技能命中统计。
  3. AI 深度匹配与千岗千面招呼语：采用 BYOK（自带密钥）模式，支持 DeepSeek 及任意 OpenAI 兼容接口，结合你本机保存的简历画像给出 0~100 匹配分、契合亮点、避坑提醒与双风格定制招呼语，一键复制、人工确认发送。
  4. 零侵入本机求职漏斗：被动感知你亲手点击的「立即沟通 / 继续沟通 / 更换沟通岗位」并自动归档 JD 快照，查看消息页时自动单向同步「沟通中 / 已约面 / 已结束」状态，支持 JSON 一键导出/导入。
  5. 隐私优先：无任何后端服务器，你的简历、API Key 与投递记录全部仅保存在本机浏览器本地存储中，绝不上传至任何第三方服务器。
  ```

### 4. 给审核员的备注（Notes for certification · 提高一次过审率！）
```text
This extension is a purely local, read-only productivity sidebar assistant for job seekers (Human-in-the-Loop).
- It NEVER performs automated clicking, mass messaging, or background scraping.
- Permissions explanation:
  * sidePanel / tabs / activeTab: Render the side panel UI and read visible job descriptions on supported job sites when the user is browsing.
  * storage: Save user's resume text, local filter rules, API key (BYOK), and job application funnel strictly locally in browser local storage. No data is ever sent to any developer-owned server.
  * host_permissions: Limited strictly to supported job sites (zhipin.com, liepin.com, lagou.com) and mainstream LLM API endpoints (DeepSeek, OpenAI, SiliconFlow, etc.) chosen by the user.
- Testing tip: You can test all features immediately without logging into any job site by switching to the built-in "粘贴" (Manual Paste JD) tab in the side panel.
```

---

## 四、 等待审核与后续更新
- 提交后微软通常在 **3~7 个工作日** 内发邮件通知审核结果。
- 以后每次迭代新版本：只需改 `package.json` 版本号 → 跑 `npm run zip` → 在 Partner Center 上传新 ZIP 即可，审核通常更快（1~3 天）。

---

Crafted with ✨ by **我一枪不开** ([@l1hang](https://github.com/l1hang))
