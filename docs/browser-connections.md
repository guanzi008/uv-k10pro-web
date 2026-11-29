# 安卓浏览器、BLE 与有线连接

核对日期：2026-11-29。本页说明浏览器连接条件及本项目实现边界；没有连接真实 UV-K10 Pro 完成验收。

## 选择连接方式

| 环境 / 方式 | 本项目行为 | 需要满足的条件 |
|---|---|---|
| 安卓浏览器 + BLE | 当实际提供 `navigator.bluetooth.requestDevice()` 时优先推荐 BLE；使用官方 K8 预设 | HTTPS、浏览器与系统授权、打开电台蓝牙，所选设备提供匹配的 GATT 服务/特征 |
| 安卓浏览器 + Web Serial | 当实际提供 `navigator.serial.requestPort()` 时显示串口入口 | Chrome 148 起增加 Android 串口支持；手机 USB 主机/OTG、数据线及串口设备仍需匹配 |
| 安卓浏览器 + WebUSB | 对实际提供 `navigator.usb.requestDevice()` 的环境显示原生 USB 入口 | USB 主机/OTG、数据线、Android USB 授权，及已核对的 K10 CDC 描述符 |
| 桌面浏览器 | 按实际接口提供串口、WebUSB、BLE 入口 | 系统驱动、设备占用、浏览器权限仍可能影响最终连接 |
| 应用内置浏览器、iOS 或其他未开放接口的环境 | 保留离线导入、编辑、导出；显示切换到完整浏览器的提示 | 不通过修改 User-Agent 或伪造 API 宣称已经支持硬件 |

**不能继续笼统声称“安卓浏览器没有 Web Serial”。** Chrome 官方 148 发布说明明确增加了 Android 支持。MDN 兼容数据进一步区分 Android Chrome 138–147 的经典蓝牙 RFCOMM 串口子集和 148 起的支持。K10 的 BLE GATT 写频不是 RFCOMM，因此旧版本出现 `navigator.serial` 不能证明其 USB 写频路径可用。页面将接口检测与这类版本提示分别处理，不按 UA 禁用真实可用的接口。

### 一手资料

- [Chrome 148：Web Serial API on Android](https://developer.chrome.com/release-notes/148?hl=en)
- [MDN 官方兼容数据：Serial](https://github.com/mdn/browser-compat-data/blob/main/api/Serial.json)
- [Chrome：Communicating with Bluetooth devices over JavaScript](https://developer.chrome.com/docs/capabilities/bluetooth)
- [Chrome：Building a device for WebUSB，Android 部分](https://developer.chrome.com/docs/capabilities/build-for-webusb#android)
- [MDN：Web Bluetooth 安全条件与权限策略](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API#security_considerations)
- [WHATWG Web Serial 实现状态](https://github.com/whatwg/serial#implementation-status)

## 安卓 BLE 使用流程

1. 在支持 Web Bluetooth 的完整浏览器直接打开 HTTPS 工作台，例如 [GitHub Pages 站点](https://guanzi008.github.io/uv-k10pro-web/)。手机访问电脑的普通 HTTP 局域网地址不是同一回事。
2. 开启电台蓝牙和手机蓝牙。若官方 App 或另一个网页正在连接电台，先断开它。
3. 点击连接按钮，选择 BLE，核对机身确为 UV-K10 Pro。保持已恢复的 K8 预设，再由浏览器设备选择器选择电台。
4. 按系统和浏览器实际提示授权。GATT 连接建立后，项目会检查 TX 写属性和 RX 通知/指示属性，订阅通知，再由编程会话执行 HELLO；HELLO 会同步电台 RTC。
5. 如果有编程密码，用当前密码完成正常认证。读取配置，编辑、检查差异，再执行写入和回读。
6. 读写期间保持页面前台，避免锁屏或切换到会暂停浏览器的后台环境。掉线后重新连接、重新读取本次基线，保留的本地工作区不会自动向新连接重放。

“检查蓝牙服务”只检查一个明确的服务及其特征，不发送 HELLO、不订阅通知、不读取或写入特征值。它可用于核实真实设备暴露的属性，不能代替后续读写验收。

## 能力检测

`inspectBrowserCapabilities()` 是同步、只读检查，依据：

- 当前页面是否为安全上下文；
- 实际存在的 `requestPort` / `requestDevice` 方法；
- 浏览器提供的 Permissions Policy 查询结果；
- 是否位于嵌入页面，以及仅用于说明和推荐的移动端/内置浏览器特征。

检测不会打开设备选择器、申请设备权限或先等待异步硬件查询。`requestDevice()` 继续在用户点击的调用链中直接发起，保留浏览器要求的临时用户激活。也没有把 `getAvailability()` 的返回值当成“蓝牙已经开启”或“电台肯定可连接”的证明；[该方法自身就不保证设备选择成功](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/getAvailability)。

## 取消、超时与重连

三个传输适配器的 `request()` / `open()`，以及 `discoverBleCharacteristics()`，现在支持 `signal` 和 `timeoutMs`。连接阶段默认超时 30 秒，从选定设备后开始；用户停留在浏览器设备选择器中的时间不计入这个计时。

- 取消后立即结束本次操作。浏览器 API 本身不提供关闭选择器的标准方法，项目会忽略迟到的选择结果，不因此打开设备或发送 HELLO。
- 取消、连接超时和显式断开先完成逻辑关闭；原生清理在后台继续。即使浏览器的串口 `cancel()` / `abort()` / `close()` 或 USB `close()` 一直不返回，也不会拖住取消结果或界面。这个返回值不代表系统已经释放设备。
- Serial / USB 在原生清理或已开始的原生 `open()` 尚未结束时，继续占有该设备句柄，拒绝同句柄重开，并提示“浏览器仍在清理”。迟到的 `open()` 成功后会再次清理；不会让已经发出的旧 `close()` 与新连接同时使用该句柄。清理一直不结束时，可尝试拔插设备或关闭页面后重新打开，不能假定立即重试就能恢复。
- BLE 使用同步 `gatt.disconnect()`。取消或超时后的迟到 GATT 连接会再检查当前 owner 后清理；设备已由新会话接管时，旧操作不会再次调用 `disconnect()` 关闭新连接。
- 每个 BLE 连接使用独立的通知队列、回调和写入序列；旧回调、旧排队帧和旧写入 Promise 的失败不能进入或阻塞新连接。
- 物理断线结束当前队列并清理回调；重新连接重新取得 GATT 对象，不复用失效的 characteristic。
- 全程没有自动重发配置写入，也不会在长写入失败后自动改成 20 字节分片重试。

## 官方 App 证据与浏览器能力的区别

默认仍按 [K8 APK 调用链证据](ble-profile.md)使用 FF12 服务、FFF2 TX、FFF3 RX，`withResponse`、完整帧、120 ms 帧间隔、明文 K8 帧及 Android 长度方言。

原生 Android App 能请求 MTU，并可传 `allow_long_write`。Web Bluetooth 没有公开等价控制。浏览器接口存在、GATT 属性匹配、HELLO 成功，都不足以独立证明后续完整 **152 字节 WRITE 帧**在该浏览器/系统/硬件组合上能够完成。应继续保留写前备份、正常权限校验、ACK 和回读，并通过实际设备验收确认。

## 本轮验证

`tests/browser-capabilities.test.mjs` 使用注入的浏览器环境核对接口、权限策略、HTTPS、Android 推荐与版本提示。`tests/transport-lifecycle.test.mjs` 使用可控的浏览器 API 替身核对同步选择器调用、取消、迟到连接、超时、同设备重连隔离及旧通知/写入队列；包含原生清理永不完成时的即时逻辑关闭、同句柄重开拦截，以及清理完成后的恢复。

这些测试验证的是网页和浏览器 API 边界上的代码行为；没有模拟 Android 系统 BLE 栈、实际 ATT MTU、无线链路、真实 USB 驱动或电台 NOR 写时序。
