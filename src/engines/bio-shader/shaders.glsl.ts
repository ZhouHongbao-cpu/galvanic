export const BG_VERT_GLSL = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const BG_FRAG_GLSL = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_agitation;
uniform float u_vitality;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2(v_uv.x * aspect, v_uv.y);
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Obsidian slate base with subtle micro-grain
  vec3 abyss = vec3(0.027, 0.031, 0.047);
  vec3 chamber = vec3(0.068, 0.080, 0.118);
  vec3 col = mix(chamber, abyss, smoothstep(0.08, 1.18, r));
  float grain = (hash21(gl_FragCoord.xy * 0.5 + fract(u_time * 0.13)) - 0.5) * 0.016;
  col += grain;

  // Etched Victorian brass astrolabe rings
  vec3 brass = vec3(0.784, 0.643, 0.365);
  float ring1 = smoothstep(0.0045, 0.001, abs(r - 0.32));
  float ring2 = smoothstep(0.0045, 0.001, abs(r - 0.58));
  float ring3 = smoothstep(0.0055, 0.0012, abs(r - 0.82));

  float rotAng = ang + u_time * (0.04 + u_agitation * 0.12);
  float ticks = smoothstep(0.92, 0.995, cos(rotAng * 36.0)) * smoothstep(0.022, 0.0, abs(r - 0.58));
  float fineTicks = smoothstep(0.95, 0.998, cos((ang - u_time * 0.03) * 72.0)) * smoothstep(0.016, 0.0, abs(r - 0.82));

  // Crosshair hairline
  float crossX = smoothstep(0.003, 0.0005, abs(p.x)) * step(r, 0.86);
  float crossY = smoothstep(0.003, 0.0005, abs(p.y)) * step(r, 0.86);

  col += brass * (ring1 * 0.16 + ring2 * 0.22 + ring3 * 0.28 + ticks * 0.35 + fineTicks * 0.25);
  col += brass * (crossX + crossY) * 0.07;

  // Ambient bio-electric aura modulated by vitality vs pathology agitation
  vec3 cyanAura = vec3(0.220, 0.949, 0.761);
  vec3 crimsonAura = vec3(0.788, 0.165, 0.227);
  vec3 auraTone = mix(crimsonAura, cyanAura, clamp(u_vitality / 100.0, 0.0, 1.0));
  float pulseWave = 0.5 + 0.5 * sin(u_time * (2.2 + u_agitation * 5.0) - r * 7.0);
  col += auraTone * exp(-r * 3.1) * (0.045 + 0.035 * pulseWave);

  outColor = vec4(col, 1.0);
}
`;

export const ARC_VERT_GLSL = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
in vec4 a_color;
in float a_energy;
out vec2 v_uv;
out vec4 v_color;
out float v_energy;
void main() {
  v_uv = a_uv;
  v_color = a_color;
  v_energy = a_energy;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const ARC_FRAG_GLSL = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_color;
in float v_energy;
uniform float u_time;
out vec4 outColor;

float noise1d(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(i * 127.1) * 43758.5453);
  float b = fract(sin((i + 1.0) * 127.1) * 43758.5453);
  return mix(a, b, u) * 2.0 - 1.0;
}

void main() {
  float speed = 3.5 + v_energy * 8.5;
  float jitter = noise1d(v_uv.x * 18.0 - u_time * speed) * 0.36
               + noise1d(v_uv.x * 41.0 + u_time * speed * 1.6) * 0.18;
  float env = sin(clamp(v_uv.x, 0.0, 1.0) * 3.14159265);
  float dist = abs(v_uv.y - jitter * env * (0.35 + 0.65 * v_energy));

  float core = smoothstep(0.26, 0.02, dist);
  float halo = exp(-dist * 3.4) * (0.45 + 0.55 * v_energy);

  float packetPos = fract(u_time * (0.85 + v_energy * 1.4));
  float packet = exp(-abs(v_uv.x - packetPos) * 11.0) * (0.5 + v_energy);

  vec3 rgb = v_color.rgb * (halo + core * 1.35) + vec3(0.92, 0.98, 1.0) * core * packet * 0.75;
  float alpha = clamp((core * 0.95 + halo * 0.65) * v_color.a, 0.0, 1.0);
  outColor = vec4(rgb, alpha);
}
`;

export const NODE_VERT_GLSL = `#version 300 es
precision highp float;
in vec2 a_center;
in vec2 a_local;
in float a_radius;
in vec4 a_color;
in vec3 a_meta;
uniform vec2 u_resolution;
out vec2 v_local;
out vec4 v_color;
out vec3 v_meta;
void main() {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 scaledOffset = vec2(a_local.x / max(aspect, 0.5), a_local.y) * a_radius;
  v_local = a_local;
  v_color = a_color;
  v_meta = a_meta;
  gl_Position = vec4(a_center + scaledOffset, 0.0, 1.0);
}
`;

export const NODE_FRAG_GLSL = `#version 300 es
precision highp float;
in vec2 v_local;
in vec4 v_color;
in vec3 v_meta;
uniform float u_time;
out vec4 outColor;

void main() {
  float r = length(v_local);
  if (r > 1.0) discard;

  float pulse = v_meta.x;
  float tumor = v_meta.y;
  float calcified = v_meta.z;
  float ang = atan(v_local.y, v_local.x);

  float beat = (1.0 - calcified) * 0.045 * sin(u_time * (3.2 + tumor * 6.5));
  float deform = (1.0 - calcified) * tumor * 0.075 * sin(ang * 5.0 - u_time * 5.5) * cos(ang * 3.0 + u_time * 3.7);
  float chamberR = 0.56 + beat + deform + pulse * 0.06;

  float outerGlow = exp(-max(r - chamberR * 0.65, 0.0) * 5.2) * (0.35 + pulse * 0.65);
  float bodyMask = smoothstep(chamberR + 0.035, chamberR - 0.035, r);
  float rimMask = smoothstep(0.045, 0.008, abs(r - chamberR));
  float brassBezel = smoothstep(0.025, 0.005, abs(r - (chamberR + 0.12)));

  vec3 darkCore = vec3(0.055, 0.067, 0.098);
  vec3 brass = vec3(0.831, 0.686, 0.388);
  vec3 innerFill = mix(darkCore, v_color.rgb * 0.52, 0.45 + pulse * 0.4);

  float vein = smoothstep(0.86, 0.99, sin(ang * 6.0 + r * 14.0 - u_time * (2.0 + pulse * 4.0)));
  innerFill += v_color.rgb * vein * 0.28 * (1.0 - calcified);

  vec3 col = v_color.rgb * outerGlow;
  col = mix(col, innerFill, bodyMask);
  col += v_color.rgb * rimMask * (1.1 + pulse * 0.7);
  col += brass * brassBezel * 0.72;

  float alpha = clamp(bodyMask * 0.96 + outerGlow * 0.62 + rimMask + brassBezel * 0.85, 0.0, 1.0);
  outColor = vec4(col, alpha);
}
`;
