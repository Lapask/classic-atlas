// ------------------------------------------------------------------ WebGL

const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' }) ?? fail('This viewer needs WebGL2.');
const ctx = ovCanvas.getContext('2d');
const MAX_TEX = gl.getParameter(gl.MAX_TEXTURE_SIZE);

function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) fail(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, shader(gl.VERTEX_SHADER, `#version 300 es
  in vec2 a; uniform vec4 uDst; uniform vec4 uSrc; uniform vec2 uView; out vec2 vUv;
  void main() {
    vec2 p = uDst.xy + a * uDst.zw;                 // CSS pixels
    gl_Position = vec4(p / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    vUv = uSrc.xy + a * uSrc.zw;
  }`));
gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `#version 300 es
  precision mediump float; in vec2 vUv; uniform sampler2D uTex; uniform float uAlpha; uniform vec4 uTint; out vec4 o;
  void main() { vec4 c = uTint.a > 0.0 ? uTint : texture(uTex, vUv); o = c * uAlpha; }`));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) fail(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
const U = Object.fromEntries(['uDst', 'uSrc', 'uView', 'uTex', 'uAlpha', 'uTint'].map((n) => [n, gl.getUniformLocation(prog, n)]));
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const quadBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
const aLoc = gl.getAttribLocation(prog, 'a');
gl.enableVertexAttribArray(aLoc);
gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
gl.enable(gl.BLEND);
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
gl.uniform1i(U.uTex, 0);

function makeTexture(src, mip) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  // Pixel art: keep pixels crisp when magnified past native size.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
