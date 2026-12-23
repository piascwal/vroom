// Petits outils WebGL2 partagés par les paysages en 3D.

export type GL = WebGL2RenderingContext;

export interface Program {
  program: WebGLProgram;
  /** Emplacement d'un uniforme ; `null` s'il n'existe pas (WebGL ignore alors l'écriture). */
  u(name: string): WebGLUniformLocation | null;
}

export function makeProgram(gl: GL, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp sampler2DShadow;\n' + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader : ' + gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Programme : ' + gl.getProgramInfoLog(program));
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    u(name) {
      let loc = cache.get(name);
      if (loc === undefined) { loc = gl.getUniformLocation(program, name); cache.set(name, loc); }
      return loc;
    },
  };
}

/** Attributs flottants entrelacés : `[emplacement, nombre de composantes]` dans l'ordre du tampon. */
export function bindFloats(gl: GL, buffer: WebGLBuffer, layout: [number, number][], divisor = 0): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = layout.reduce((n, [, size]) => n + size, 0) * 4;
  let offset = 0;
  for (const [loc, size] of layout) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(loc, divisor);
    offset += size * 4;
  }
}

export function staticBuffer(gl: GL, data: Float32Array): WebGLBuffer {
  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

/** Filtrage trilinéaire et anisotrope : sans lui, la route n'est qu'une bouillie au loin. */
export function mipmapped(gl: GL, wrapS: number, wrapT: number): void {
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
}
