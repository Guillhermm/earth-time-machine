// A lost WebGL context is not recoverable by this code: every texture and buffer is gone.
// Cancelling the event lets the browser restore the context, and a reload then rebuilds the scene.
export const watchContext = (canvas, { lost, reload = () => location.reload() }) => {
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost(); });
  canvas.addEventListener('webglcontextrestored', () => reload());
};

// What the device draws with, as the browser names it, and its memory, for the small print under a failure. Read once, early:
// after a context is lost the browser may refuse a new one.
let named = null;
export const graphicsName = () => {
  if (named !== null) return named;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    named = gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no WebGL 2';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    named = '';
  }
  if (navigator.deviceMemory) named += ` · ${navigator.deviceMemory} GB`;
  return named;
};
