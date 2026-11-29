// SPDX-License-Identifier: MIT

const methodNames = Object.freeze({ serial: ['serial', 'requestPort'], usb: ['usb', 'requestDevice'], ble: ['bluetooth', 'requestDevice'] });

function isTopLevel() {
  try { return !globalThis.window || globalThis.window.top === globalThis.window; }
  catch { return false; }
}

function policyAllows(document, feature) {
  const policy = document?.permissionsPolicy ?? document?.featurePolicy;
  if (typeof policy?.allowsFeature !== 'function') return null;
  try { return policy.allowsFeature(feature); }
  catch { return null; }
}

/** Read-only, synchronous detection: never consumes the click needed by a device chooser. */
export function inspectBrowserCapabilities({ navigator = globalThis.navigator, document = globalThis.document,
  secureContext = globalThis.isSecureContext === true, topLevel = isTopLevel() } = {}) {
  const ua = navigator?.userAgent ?? '';
  const platform = /Android/i.test(ua) || navigator?.userAgentData?.platform === 'Android' ? 'android'
    : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator?.maxTouchPoints > 1) ? 'ios' : 'desktop';
  const embedded = /;\s*wv\)|\bWebView\b|MicroMessenger|\bQQ\//i.test(ua);
  const result = { secureContext: secureContext === true, topLevel: Boolean(topLevel), platform, embedded };
  for (const [kind, [api, method]] of Object.entries(methodNames)) {
    const available = typeof navigator?.[api]?.[method] === 'function';
    const policy = available ? policyAllows(document, api) : null;
    result[kind] = result.secureContext && available && policy !== false;
    result[`${kind}Reason`] = !result.secureContext ? '当前页面不是安全上下文。请直接打开 HTTPS 站点；手机访问电脑的普通 HTTP 局域网地址不能使用设备接口。'
      : policy === false ? '当前页面的权限策略禁止此设备接口。请在完整浏览器中直接打开工作台网址。'
      : !available ? kind === 'ble' ? '当前浏览器没有开放 Web Bluetooth。请在支持该接口的完整浏览器中打开，例如安卓 Chrome。'
        : kind === 'serial' ? '当前浏览器没有开放 Web Serial。可尝试蓝牙或原生 USB；安卓 Chrome 148 起提供串口支持。'
        : '当前浏览器没有开放 WebUSB。可尝试蓝牙或串口。'
      : kind === 'ble' ? '可请求 BLE 设备。需开启电台蓝牙并在系统提示中允许附近设备访问；K10 Pro 使用已核对的 K8 预设。'
      : kind === 'serial' ? platform === 'android'
        ? '可请求串口。USB 写频需手机支持 USB 主机/OTG 和数据线；旧版安卓 Chrome 的串口可能仅支持经典蓝牙，建议更新至 148 或更高版本。'
        : '可请求串口。选择电台对应的端口或写频线，关闭占用端口的其他软件。'
      : '可请求原生 USB。仅支持已核对的 K10 USB CDC 描述符；安卓需 USB 主机/OTG、数据线及系统 USB 授权。';
  }
  result.recommendedTransport = (platform === 'android' && result.ble ? 'ble' : ['serial', 'usb', 'ble'].find(kind => result[kind])) ?? null;
  result.environmentSummary = !result.secureContext ? '当前环境只能离线编辑，请切换到 HTTPS 后连接电台。'
    : embedded ? '检测到应用内置浏览器特征。若无法弹出设备选择器，请在完整浏览器直接打开本页。'
    : !result.topLevel ? '当前工作台位于嵌入页面中；设备权限受外层页面限制，建议直接打开本站。'
    : platform === 'android' ? '安卓可优先尝试 BLE；有线连接按浏览器实际开放的串口或 WebUSB 接口选择。'
    : !result.recommendedTransport ? '当前浏览器未开放受支持的设备接口，仍可离线导入、编辑和导出配置。'
    : '设备接口已按当前浏览器能力检测；接口存在不代表电台已连接或硬件读写已验证。';
  return Object.freeze(result);
}

/** Explain browser errors without pretending to know a device's physical state. */
export function formatConnectionError(error, transport = '') {
  const code = error?.code, name = error?.name;
  if (code === 'CANCELLED' || name === 'AbortError') return '连接操作已取消；迟到的设备选择或连接结果不会建立编程会话。';
  if (code === 'CONNECTION_TIMEOUT') return '设备连接阶段超时。检查电台状态、系统授权，以及是否被官方 App、CPS 或其他网页占用后重试。';
  if (name === 'NotFoundError') return transport === 'ble'
    ? '未选择到蓝牙设备。请开启电台蓝牙和手机蓝牙，允许浏览器访问附近设备，再重新点击连接。'
    : '未选择到设备。请检查数据线、USB 主机/OTG 和系统授权，再重新点击连接。';
  if (name === 'NotAllowedError' || name === 'SecurityError') return '浏览器未允许访问设备。请使用 HTTPS，在完整浏览器中直接打开本站，并通过页面按钮重新选择、授权设备。';
  if (code === 'CONNECTION_CLOSING') return '本次连接已结束，但浏览器仍在清理该设备的原生连接。清理完成前不能重新打开同一设备；请稍后重试，持续占用时可拔插设备或关闭本页面后重新打开。';
  if (code === 'BLE_CONNECTION_BUSY' || code === 'CONNECTION_BUSY' || code === 'BLE_DISCOVERY_BUSY')
    return '该设备已有连接或连接操作正在进行。请先断开现有会话，再重试。';
  if (code === 'BLE_CHARACTERISTIC_MISMATCH') return '所选设备的蓝牙特征不符合当前 K10 Pro 配置。请核对机身型号，并用“检查蓝牙服务”查看实际特征。';
  if (code === 'BLE_GATT_UNAVAILABLE') return '所选设备没有可用的 BLE GATT 服务，无法使用 K10 Pro 蓝牙写频协议。';
  if (code === 'UNKNOWN_USB_PROFILE') return 'USB 接口与已核对的 K10 Pro CDC 配置不同。请核对设备和线材，或改用可用的串口、BLE 方式。';
  if (code === 'DISCONNECTED' || name === 'NetworkError') return transport === 'ble'
    ? '蓝牙连接中断或 GATT 操作失败。请让电台靠近手机、保持页面前台，并关闭其他占用电台蓝牙的应用；重新连接读取后再继续。'
    : '设备连接中断或传输失败。请检查数据线、USB 主机/OTG 和设备占用情况，重新连接读取后再继续。';
  if (code === 'API_UNAVAILABLE') return '当前浏览器或页面环境不支持所选设备接口。请查看连接方式下的兼容性说明。';
  return error?.message || String(error);
}
