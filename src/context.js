// A lost WebGL context is not recoverable by this code: every texture and buffer is gone.
// Cancelling the event lets the browser restore the context, and a reload then rebuilds the scene.
export const watchContext = (canvas, { lost, reload = () => location.reload() }) => {
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost(); });
  canvas.addEventListener('webglcontextrestored', () => reload());
};
