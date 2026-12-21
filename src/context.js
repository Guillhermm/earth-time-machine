// A lost WebGL context is not recoverable by this code: every texture and buffer is gone.
// Cancelling the event lets the browser restore the context, and a reload then rebuilds the scene.
export const watchContext = (canvas, { lost, reload = () => location.reload() }) => {
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost(); });
  canvas.addEventListener('webglcontextrestored', () => reload());
};

// What the device draws with, as the browser names it, for the small print under a failure.
export const graphicsName = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no WebGL 2';
    const named = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  } catch {
    return '';
  }
};
