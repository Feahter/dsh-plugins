# 邮件管理流程（固化版）

这是插件背后的固定动作。工具是手，这份文档是工序：什么时候跑、跑什么、什么不许做。

## 0. 前置条件（一次性）

- `~/.dsh/qqmail/credentials.json` 存在且权限 600，内容是 QQ 邮箱地址 + IMAP 授权码。
- `qqmail_status` 返回 `ok: true`，并且 `folders` 里能看到 `Archive`（归档目标）。没有就先在 QQ 邮箱网页端建一个。

## 1. 触发

| 场景 | 动作 |
| --- | --- |
| 每天固定一次（推荐 09:00） | `qqmail_digest {days: 1}`，把结果给用户 |
| 用户说「看下邮箱」 | `qqmail_digest {days: 3}`；用户要细节再 `qqmail_triage` |
| 用户问某封邮件 | `qqmail_list` 定位 UID → `qqmail_read` |
| 用户说「清理一下」 | 先 `qqmail_triage {days: 30}`，把噪音发件人列给用户，再问是否归档 |

## 2. 每日流程（四步，不许跳）

1. **体检**：`qqmail_status`。失败就停，报错误码（`missing-credentials` / `network` / `folder`），不要重试第二次。
2. **扫描**：`qqmail_digest {days: 1, maxBodies: 8}`。产物落在 `~/.dsh/qqmail/digests/`。
3. **判读**：只把「需要你处理」里的条目呈现给用户。噪音只报总量和前三个来源，不逐条念。
4. **执行**（仅当用户在当次对话里明确要求）：`qqmail_apply {action: "mark-read" | "archive", uids: [...], confirm: true}`。

## 3. 门禁

- **改邮箱状态必须当次明确授权**：`qqmail_apply` 没有 `confirm: true` 一律拒绝。用户上一轮的「以后都这样」不算当次授权。
- **UID 必须来自同一次扫描**：不要把历史会话里的 UID 拿来归档，UID 会随邮件增删变化。
- **单次上限 200 封**。超过就分批，并在第一批之后核对结果再继续。
- **归档前确认目标文件夹存在**；不存在就报错让用户建，不要自动创建。
- **不永久删信、不发信**。归档 = 复制到 `Archive` → 打 `\Seen` → `UID EXPUNGE` 只清掉这几个 UID；服务器不支持 `UIDPLUS` 时直接报 `unsupported`，不做整箱 `EXPUNGE`。要彻底删除，引导用户去 QQ 邮箱网页端。

## 4. 判读口径

- `keep` = 可能有人在等你：真人来信、代码仓库告警（安全公告、CI 失败、PR/issue 提到你）、账号安全通知、账单与合同。
- `noise` = 订阅、营销、产品动态、状态页重复告警、招聘推荐。
- `code` = 验证码类。超过 10 分钟基本已失效，只在用户当场问起时才展开。

判错的处理：先改 `~/.dsh/qqmail/rules.json`（加域名或主题正则），再重跑 `qqmail_triage` 验证，不要在代码里加特例。

## 5. 失败与降级

| 现象 | 含义 | 处理 |
| --- | --- | --- |
| `missing-credentials` | 没有授权码或文件不可读 | 让用户按 README 生成授权码，不要索要 QQ 密码 |
| `network` / `timeout` | 连不上 imap.qq.com | 报一次，停；不要连打三次 |
| `folder` | 文件夹名不存在（中文名要 UTF-7 编码） | 用 `qqmail_status` 列出的原名 |
| `confirmation-required` | 忘了 confirm | 有当次授权才补 `confirm: true` |

## 6. 验收

- 每天一次摘要：`~/.dsh/qqmail/digests/` 里能看到当天文件。
- 归档后：`qqmail_list {folder: "Archive", limit: 5}` 能看到被归档的邮件，INBOX 未读数下降。
- 只读工具不改变 `qqmail_status` 的 `inbox.unread`。
