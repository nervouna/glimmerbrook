export const WATER_VERTEX = `
uniform mat4 uShadowMatrix;

varying vec3 vWorldPos;
varying vec3 vShadowCoord;

void main() {
  #ifdef USE_INSTANCING
    vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  #endif
  vWorldPos = worldPosition.xyz;
  vShadowCoord = (uShadowMatrix * worldPosition).xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const WATER_FRAGMENT = `
uniform sampler2D uOpaqueDepthTex;
uniform sampler2D uOpaqueColorTex;
uniform bool uReflectionReady;
uniform vec2 uReflectionStep;
uniform float uReflectivity;
uniform vec2 uResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uCameraSinElev;

uniform float uTime;
uniform vec2 uFlowDirection;
uniform float uFlowSpeed;
uniform vec2 uFountainCenter;
uniform float uRainIntensity;
uniform float uFoamDepth;
uniform float uMidDepth;
uniform float uDeepDepth;

uniform vec3 uWaterShallow;
uniform vec3 uWaterMid;
uniform vec3 uWaterDeep;
uniform vec3 uWaterFoam;
uniform vec3 uSkyColor;
uniform sampler2D uShadowMap;
uniform float uHasShadowMap;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uMistStart;
uniform float uMistMax;
uniform vec3 uColorGradeTint;
uniform float uNightFactor;

uniform vec3 uPointLightPos[8];
uniform vec3 uPointLightColor[8];
uniform float uPointLightRadius[8];
uniform int uPointLightCount;

varying vec3 vWorldPos;
varying vec3 vShadowCoord;

float sunlight() {
  if (uHasShadowMap < 0.5 || any(lessThan(vShadowCoord, vec3(0.0))) ||
      any(greaterThan(vShadowCoord, vec3(1.0)))) return 1.0;
  float blocker = texture2D(uShadowMap, vShadowCoord.xy).r;
  return step(vShadowCoord.z - 0.00065, blocker);
}

vec4 shoreReflection(vec2 uv, float depthRange) {
  if (!uReflectionReady || uv.x <= 0.0 || uv.x >= 1.0) return vec4(0.0);
  float previousHeight = 0.0;
  float previousGap = 0.0;
  float pixelsPerHeight = uReflectionStep.x * uResolution.y;
  for (int i = 0; i < 11; i++) {
    float t = float(i);
    float height = 0.055 + t * (0.085 + t * 0.019);
    height = max(1.0, floor(height * pixelsPerHeight + 0.5)) / pixelsPerHeight;
    vec2 source = uv + vec2(0.0, height * uReflectionStep.x);
    if (source.y >= 1.0) break;
    float depth = texture2D(uOpaqueDepthTex, source).r;
    if (depth >= 0.9999) break;
    float gap = (depth - gl_FragCoord.z) * depthRange - height * uReflectionStep.y;
    if (gap <= 0.04) {
      if (gap < 0.0 && previousGap > 0.0) {
        float fraction = previousGap / max(previousGap - gap, 0.0001);
        height = mix(previousHeight, height, fraction);
        source.y = uv.y + height * uReflectionStep.x;
        depth = texture2D(uOpaqueDepthTex, source).r;
        gap = (depth - gl_FragCoord.z) * depthRange - height * uReflectionStep.y;
      }
      float sceneHeight = height - gap * uCameraSinElev;
      if (depth >= 0.9999 || sceneHeight < 0.018 || abs(gap) > 0.17) break;
      float edge = min(min(source.x, 1.0 - source.x), 1.0 - source.y);
      float confidence = smoothstep(0.0, 0.025, edge) * (1.0 - smoothstep(0.045, 0.17, abs(gap)));
      confidence *= 1.0 - smoothstep(1.45, 2.8, height);
      return vec4(texture2D(uOpaqueColorTex, source).rgb, confidence);
    }
    previousHeight = height;
    previousGap = gap;
  }
  return vec4(0.0);
}

float rainRing(vec2 p) {
  vec2 cell = floor(p);
  float seed = fract(dot(cell, vec2(0.38197, 0.75488)));
  float cycle = uTime * 0.79 + seed;
  float age = fract(cycle);
  if (age > 0.48) return 0.0;
  vec2 center = 0.31 + 0.38 * fract(vec2(17.3, 41.7) * seed + floor(cycle) * vec2(0.43, 0.71));
  float d = length(fract(p) - center);
  float ring = 1.0 - smoothstep(0.018, 0.052, abs(d - 0.035 - age * 0.49));
  return ring * (1.0 - smoothstep(0.16, 0.48, age));
}

float foamCurl(vec2 stream) {
  vec2 cell = floor(stream);
  float seed = fract(dot(cell, vec2(0.618, 0.413)));
  vec2 q = fract(stream) - 0.32 - 0.36 * fract(seed * vec2(7.9, 13.7));
  q.x *= 0.68;
  float arc = 1.0 - smoothstep(0.018, 0.052, abs(length(q) - 0.115));
  return arc * smoothstep(-0.06, 0.035, q.x + q.y * 0.6) * smoothstep(0.45, 0.8, seed);
}

vec3 lanternLight(vec2 p, vec2 right, vec2 towardEye, float ripple, float crest) {
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uPointLightCount) break;
    vec2 offset = p - uPointLightPos[i].xz;
    float radius = max(uPointLightRadius[i], 0.001);
    float distanceSq = dot(offset, offset);
    if (distanceSq >= radius * radius) continue;
    float falloff = 1.0 - sqrt(distanceSq) / radius;
    float height = max(0.0, uPointLightPos[i].y - vWorldPos.y);
    float along = dot(offset, towardEye);
    float across = abs(dot(offset, right) + ripple * 0.24);
    float width = 0.18 + 0.09 * max(0.0, along);
    float streak = 1.0 - smoothstep(width * 0.35, width, across);
    streak *= smoothstep(-0.35, 0.35, along) * (1.0 - smoothstep(height, height + 2.6, along));
    glow += uPointLightColor[i] * falloff * (0.055 * falloff + streak * (0.06 + crest * 0.42));
  }
  return glow;
}

void main() {
  vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float opaqueDepth = texture2D(uOpaqueDepthTex, screenUv).r;
  float depthRange = max(uCameraFar - uCameraNear, 0.001);
  float rayDiff = max(0.0, (opaqueDepth - gl_FragCoord.z) * depthRange);
  float waterDepth = rayDiff * max(uCameraSinElev, 0.1);
  if (opaqueDepth >= 0.9999) waterDepth = uDeepDepth * 1.5;

  vec2 p = (floor(vWorldPos.xz * 16.0) + 0.5) / 16.0;
  vec2 right = vec2(viewMatrix[0][0], viewMatrix[2][0]);
  vec2 towardEye = vec2(-right.y, right.x);
  float magnitude = length(uFlowDirection);
  float current = magnitude * uFlowSpeed;
  vec2 axis = magnitude > 0.001 ? uFlowDirection / magnitude : vec2(1.0, 0.0);
  vec2 drift = p - uFlowDirection * (uTime * uFlowSpeed);
  vec2 stream = vec2(dot(drift, axis), dot(drift, vec2(-axis.y, axis.x)));
  float bend = sin(stream.x * 2.2 + sin(stream.y * 3.4) + uTime * 0.48);
  stream.y += 0.084 * bend;
  float crossWave = sin(stream.y * 8.4 + 1.7 * bend + uTime * 0.76);
  float ripple = 0.56 * crossWave + 0.44 * sin(dot(drift, vec2(4.8, -5.6)) - uTime * 0.92);
  float jet = 0.0;
  if (magnitude < 0.001 && uFlowSpeed > 0.0) {
    float radius = length(p - uFountainCenter);
    float wave = sin(radius * 17.0 - uTime * uFlowSpeed * 12.0 + ripple);
    ripple = mix(ripple, wave, 0.68);
    jet = smoothstep(0.82, 0.98, wave) * (1.0 - smoothstep(0.92, 1.5, radius));
  }

  float rain = 0.0;
  if (uRainIntensity > 0.0) rain = rainRing(p) * uRainIntensity;
  float skyDrift = sin(dot(p, vec2(0.63, -0.92)) + 0.55 * bend + uTime * 0.18);
  float wash = floor(2.0 + 1.1 * ripple + 0.86 * skyDrift) / 3.0;
  float depth = waterDepth + (wash - 0.5) * 0.06;
  vec3 mint = mix(uWaterShallow, uWaterFoam, 0.11);
  vec3 teal = mix(uWaterDeep, uWaterMid, 0.14);
  float middle = smoothstep(0.08, uMidDepth + 0.12, depth);
  float deep = smoothstep(uMidDepth, uDeepDepth, depth);
  vec3 albedo = mix(mint, uWaterMid, floor(middle * 4.0 + 0.5) * 0.25);
  albedo = mix(albedo, teal, floor(deep * 4.0 + 0.5) * 0.25);
  float shore = 1.0 - smoothstep(0.0, uFoamDepth * 1.9, waterDepth);
  float sun = sunlight();
  float caustic = 1.0 - smoothstep(0.035, 0.18, abs(crossWave + sin(stream.x * 7.2 + ripple - uTime)));
  albedo = mix(albedo, uWaterFoam, caustic * (1.0 - deep) * sun * 0.085);
  vec3 ambient = uAmbientColor * uAmbientIntensity + uSkyColor * 0.22;
  vec3 direct = uSunColor * uSunIntensity * mix(0.16, 0.55, sun);
  vec3 light = ambient + direct;
  vec3 color = albedo * light * (0.90 + 0.16 * wash) * (1.0 - 0.18 * shore);

  float chop = 0.85 + 1.7 * current + 0.65 * uRainIntensity;
  float shift = floor(ripple * chop + rain + 0.5);
  vec4 reflected = shoreReflection(screenUv + vec2(shift / uResolution.x, 0.0), depthRange);
  float clearWater = smoothstep(0.015, 0.27, waterDepth);
  float mirror = uReflectivity * (0.62 + 0.38 * clearWater) * (1.0 - 0.32 * uRainIntensity);
  vec3 sky = mix(uSkyColor, uFogColor, wash * 0.35);
  color = mix(color, sky, (0.04 + 0.065 * wash) * clearWater * (1.0 - reflected.a));
  color = mix(color, reflected.rgb, reflected.a * mirror * (0.83 + 0.17 * crossWave));

  float reach = dot(p, towardEye);
  float facets = sin(reach * 15.0 + ripple * 1.8 + uTime * 1.32);
  float crest = smoothstep(0.68, 0.96, facets) * smoothstep(-0.15, 0.72, ripple + 0.28 * bend);
  float sunX = dot(uSunDir.xz, right);
  float lane = dot(p - cameraPosition.xz, right) - 3.6 * sunX + 0.65 * ripple;
  float path = 1.0 - smoothstep(0.2, 2.6, abs(lane));
  float facing = clamp(0.65 - 0.42 * dot(uSunDir.xz, towardEye), 0.25, 1.0);
  float lowSun = 1.0 - smoothstep(0.2, 0.75, uSunDir.y);
  float sheen = path * facing * (0.08 * wash + 0.58 * crest) * (0.48 + lowSun);
  vec3 glint = mix(uSunColor * uSunIntensity, uWaterFoam * 0.44, smoothstep(0.72, 1.0, uNightFactor));
  color += glint * (sheen + crest * 0.064) * sun * (1.0 - 0.88 * uRainIntensity);
  color += lanternLight(p, right, towardEye, ripple, crest);

  float filament = sin(stream.y * 17.0 + bend);
  float runnel = smoothstep(0.86, 0.99, filament) * smoothstep(0.55, 0.94, bend);
  float foam = foamCurl(stream) * (shore + 0.32 * current);
  float detail = runnel * current * 0.34 + foam * 0.55 + jet * 0.24 + rain * 0.36;
  color = mix(color, uWaterFoam * light, min(detail, 0.65));

  color = mix(color, color * uColorGradeTint, 0.28);
  float viewDist = uCameraNear + gl_FragCoord.z * depthRange;
  float mistDist = max(0.0, viewDist - uMistStart);
  float mistFactor = clamp(1.0 - exp(-mistDist * uFogDensity * 1.2), 0.0, uMistMax);
  color = mix(color, uFogColor, mistFactor);
  float alpha = mix(0.54, 0.84 + 0.13 * deep, smoothstep(0.0, 0.065, waterDepth));
  gl_FragColor = vec4(color, alpha);
}
`;
