// 本地桥接模块：替代 Crayon 平台注入的 playlabs-boot。
// 游戏只用到 exposeBridge()，作用是把 player/scene/camera/renderer/input/start
// 挂到 window.__PROBE / window.__START 上（用于调试和外部自动化检测）。
export function exposeBridge(handles = {}) {
  const probe = (typeof window !== 'undefined' && window.__PROBE) || {};
  const { player, camera, scene, renderer, start, input } = handles;
  if (player) probe.player = player;
  if (camera) probe.camera = camera;
  if (scene) probe.scene = scene;
  if (renderer) probe.renderer = renderer;
  if (input && typeof input === 'object') probe.input = input;
  if (typeof window !== 'undefined') {
    window.__PROBE = probe;
    if (typeof start === 'function') window.__START = start;
  }
  return probe;
}