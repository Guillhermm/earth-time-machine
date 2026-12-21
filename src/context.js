// A lost WebGL context is not recoverable by this code: every texture and buffer is gone.
// Cancelling the event lets the browser restore the context, and a reload then rebuilds the scene.
export const watchContext = (canvas, { lost, reload = () => location.reload() }) => {
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost(); });
  canvas.addEventListener('webglcontextrestored', () => reload());
};

// What the device draws with, as the browser names it, and its memory, for the small print under a failure, and whether it
// takes ETC2 pictures as they are. Read once, early: after a context is lost the browser may refuse a new one.
let probed = null;
const probe = () => {
  if (probed) return probed;
  probed = { name: '', etc: false };
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    probed.name = gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no WebGL 2';
    probed.etc = Boolean(gl?.getExtension('WEBGL_compressed_texture_etc'));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // Neither is known; the small print stays short and the pictures come as WebP.
  }
  if (navigator.deviceMemory) probed.name += ` · ${navigator.deviceMemory} GB`;
  return probed;
};
export const graphicsName = () => probe().name;
export const takesEtc = () => probe().etc;
