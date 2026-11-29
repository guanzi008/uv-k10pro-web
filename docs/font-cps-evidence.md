# UV-K10 Pro 字库 / 资源写入：官方 CPS 证据

对固定 SHA-256 的官方 **UV-K10 Pro CPS 0.56** 静态分析确认：界面中的“资源文件”使用 `.ZK` 扩展名，**将完整文件字节从外部 NOR 地址 `0x50000` 开始连续写入**。单机更新路径把长度补齐到 128 字节的整数倍，补充字节为 `00`。它不调用程序固件 `.bin` 的版本字段剥离、解混淆或文件 CRC 检查。

这确定了资源导入的起始地址与传输方式，**尚未确定官方完整 `.ZK` 文件长度或资源分区末端**。`.ZK` 原样传输不等于文件内部没有头、索引或其他资源；只是 CPS 没有先解析这些内容再发送。文件扩展名也不是型号签名。

本文是二进制静态证据，不是电台实测记录。没有运行厂商安装器、EXE、DLL 或 APK；仓库没有附带厂商程序、字库、完整参数 JSON 或完整反编译代码。

## 1. 样本和官方下载范围

来源为 [UV-K10 Pro 产品页](https://qsfj.com/products/11145)、[官方 CPS 条目 11390](https://cms.qsfj.com/api/entries/files/11390?fl-language=en) 和 [Android 条目 11398](https://cms.qsfj.com/api/entries/files/11398?fl-language=en)。

| 样本 | 大小 | SHA-256 |
|---|---:|---|
| 官方 `UV-K10-Pro-0.56.rar` | 1,178,625 字节 | `4a61d69d342b261175dd5d005fa4d014db5d292f4b5d14161e6ba0a4d77bfaa7` |
| RAR 内的 Setup Factory 安装器 | 1,341,428 字节 | `ad891682d9e30893d1ae4d579cc7a2d92fd84a2ff9b7c5333a6138e2c21c29ba` |
| 安装器内实际 `UV-K10 Pro.exe` | 910,336 字节 | `79c9b3429187f7fca13cc8971d0e5fd46184f078127f149f333a267b99815132` |
| 官方 Android `1.1.0-64` APK | 30,842,842 字节 | `b12adceddfe49c7df04eab3b8b6dbc336d7a6eb32a0df62bc75b7e978559d048` |
| APK 内的 `assets/flutter_assets/assets/K8.json` | 175,298 字节 | `5df044c86a2a2eee8fd4b709bf47c1a6cfeb030b30d23c3010b09f19593dfc5f` |

安装器仅按容器格式静态提取，未启动。下文所有 .NET token 和 RVA 均对应表中的 **910,336 字节程序集**，不对应外层安装器。程序集中的 `K7` 命名空间是该固定 UV-K10 Pro 样本的内部名称，不构成对其他 K7、K82、UV5、UV-K5 或 TK11 的兼容证据。

2026-11-29 的[官方产品关联下载列表](https://cms.qsfj.com/api/entries/files?filter%5Bproducts%5D=11145&fl-language=zh)共六条，返回一页且总数为六：英文固件 11434、中文固件 11411、英文 APK 11398、CPS 0.56 的 11390、中文 CPS 11237、中文 APK 11234。该列表没有独立的 `.ZK` 条目。实际提取的 CPS 0.56 安装内容中也没有 `.ZK` 附件。

中文固件 / 中文 CPS 条目指向百度网盘，本次没有取得其文件内容；因此不能由以上列表推断“官方从未发布过字库”。没有用其他型号的中文字库补足本型号的未知范围。下载列表的摘要、条目和边界记录在 [`evidence/font-cps.json`](evidence/font-cps.json)。

## 2. 从按钮到 NOR 写入的数据流

| 作用 | 精确方法 | Token / RVA | 确认结果 |
|---|---|---|---|
| 选择资源文件 | `K7.wfm_firmware.btnBrowse_Click` | `06000494 / 0x76664` | `btnBrowseRes` 对应 `resource` 路径键，文件过滤器为 `(*.ZK)\|*.ZK` |
| 点击资源升级 | `K7.wfm_firmware.btnUpdate_Click` | `06000498 / 0x76A20` | `btnUpdateRes` 将 `main.m_Progress` 设为 `resource` |
| 工作线程分派 | `K7.wfm_progress.backgroundWorker1_DoWork` | `060004E2 / 0x7E5BC` | `resource` 分支调用 `Resource` |
| 打开原始资源 | `K7.wfm_progress.Resource` | `060004EA / 0x7F5DC` | `File.OpenRead`、按 `Stream.Length` 分配 byte 数组、读完整文件；调用 `downloadFile(bytes, 327680)` |
| 单机连续写入 | `K7.wfm_progress.downloadFile` | `060004EC / 0x7F830` | 128 字节补零与分块；`Link(5)`；比较 `protocol_struct.Model` 与 `main.ModelVersion`；顺序写入 |
| 批量资源写入 | `K7.wfm_firmware.downloadFile` / `UpdataFile` | `060004A3 / 0x775F0`；`060004A1 / 0x77434` | 资源模式同样使用 `0x50000` 起点 |
| 普通写命令 | `K7.protocol_struct.Write` | `060002C2 / 0x4A298` | 使用普通 `0x02C5`，advance flag 保持零 |
| 普通读命令 | `K7.protocol_struct.Read` | `060002BD / 0x49E88` | 存在普通 `0x02C3`；资源更新路径没有调用它作写后读回 |

`Resource` 路径中，文件数组直接作为 `downloadFile` 的参数，地址常量为十进制 `327680 = 0x50000`。未观察到固定文件长度、文件型号魔数、文件 checksum 或额外的资源擦除命令。不能把 MCU 程序文件解析器的 CRC16/XMODEM、XOR 或版本头规则移植到 `.ZK`。

`downloadFile` 的 128 字节补齐发生在新建的 .NET byte 数组中，再用 `Array.Copy` 复制原文件字节，所以尾部新增字节为零。对于长度 `N` 的文件，CPS 单机路径实际发送的区间是：

```text
[0x50000, 0x50000 + ceil(N / 128) * 128)
```

这个公式描述 CPS 的行为，不是允许任意文件或任意长度写入电台的安全条件。它也不能推出完整字库应有多大。对于本机备份，恢复备份记录的精确字节和范围更有意义，不能为了模仿 CPS 补零而丢失原本扇区的其他字节。

## 3. 传输字段与校验含义

资源更新复用普通参数写入协议，以下偏移相对解码后的 body 起点：

| 字段 | 偏移 / 值 |
|---|---|
| WRITE command | `+0 = 0x02C5` |
| CPS declared length | `+2 = 12` |
| NOR 地址 | `+4`，32 位小端，从 `0x50000` 开始递增 |
| 有效 count | `+8`，16 位小端；单机资源流每块 128 |
| advance flag | `+10 = 0` |
| 保留字节 | `+11 = 0` |
| session / magiccode | `+12`，32 位小端 |
| 数据槽 | `+16`，固定 128 字节 |
| 写入应答 | command `0x02C6` |

`Write` 先 `initobj` 清零请求结构，再填地址、count、session、数据等字段；没有给 `u8AdvanceFlag` 或保留字段赋值。高地址写入的扇区处理方式来自电台固件按地址选择，**不需要引入所谓“字库擦除 flag”**。[固件消费者和扇区实验](font-firmware-evidence.md)记录了该行为的原指令证据；通用协议边界见 [protocol.md](protocol.md)。

CPS 仍通过普通帧封装使用 CRC16/X25 和串口 XOR。这是传输帧校验，与“资源文件自身是否带校验”不同。此处确认的是 CPS 没有检查资源文件自己的 checksum，不能说通信没有 CRC。

官方单机资源更新只等待写入应答，没有逐块读回资源，也没有在结束时计算已写 NOR 的整体哈希。`Resource` 在 `downloadFile` 正常返回之后等待 1000 ms、调用 `Reboot`，然后根据返回值显示成功或失败；即使返回失败，这个函数的代码顺序仍可能先发 reboot。Web 实现应保留自己的真实备份、异常停机和写后字节核对，不能把 ACK 单独当作已写入证明。

## 4. 备份范围与 Android 证据的边界

静态检查扫描了这份程序集内 1,316 个带 IL 的方法。字面常量 `0x50000` 只出现在上述两处资源写入路径，已识别的资源按钮也都是文件选择 / 写入。本次**没有确证 CPS 自带资源备份按钮、完整资源区的固定读出长度或官方 `.ZK` 的终止地址**。这不是声称通用 READ 无法读该区；通用读命令与原厂固件的访问范围已经在协议文档和固件实验中独立确认。

如将 `0x50000..0x1FEFFF` 做成可访问高区备份，应准确描述为“资源区原始备份，包含字库及其他资源”，并随文件保存起点、长度、固件范围和校验值。`0x1FF000` 是当前已验证编程 handler 的访问上限，不是从 `.ZK` 文件头恢复的官方字库末端；25Q32 的 4 MiB 总容量也不是该 handler 能完整备份的大小。已知字形消费者的最高地址同样只能证明该处被使用，不能独自证明整个资源包恰好在此结束。

Android 1.1.0-64 的 APK 中，产品资产表只列出 `UV-K10 Pro`，目标配置是 `deviceModel: K8`。ZIP 中没有 `.ZK` 文件，K8 配置的根功能组也没有 font / resource 项。APK 中的 MaterialIcons / CupertinoIcons 是 Flutter 手机界面字体，与电台 NOR 字库不是同一资源。

这些事实不等于已证明 APK 的全部编译代码都没有字库更新功能；本次 APK 检查范围是实际资产与 K8 配置，没有凭其他型号资产、翻译字符串或 UI 字体推断新的升级命令。Web 蓝牙通讯可复用已验证的 K8 通用 READ / WRITE 会话，不能把该扩展功能表述为“已复现官方 App 字库按钮”。

## 5. 复现

需要自行提供表中固定 SHA-256 的官方 CPS 主程序。研究环境依赖 `dnfile 0.18.0`、`dncil 1.0.2`；APK ZIP / CMS 元数据检查只使用 Python 标准库。Web 应用不依赖这些 Python 包。

```sh
python tests/reference/check-cps-font.py /path/to/UV-K10-Pro.exe \
  --apk /path/to/QUANSHENG-1.1.0-64.apk \
  --cms-index /path/to/model-11145-downloads.json \
  --output /path/to/font-cps.json
```

`--apk` 和 `--cms-index` 可省略；提供时同样检查固定样本摘要，CMS 只接受本次已检查的 2026-11-29 快照。脚本先核对程序集摘要，再检查按钮分派、原始文件数据流、地址、补齐、ModelVersion 比较、WRITE flag、没有资源读回及固定地址引用的方法集合。遇到不同版本或断言不符即失败，不自动把其他样本的结果混入当前型号。

已提交的 [`evidence/font-cps.json`](evidence/font-cps.json) 是此脚本对固定样本的实际输出。尚缺官方 `.ZK` payload，因此其中 `raw_payload_length`、`official_payload_sha256`、`official_partition_end_exclusive` 均保持 `null`，不会用猜测填补。
