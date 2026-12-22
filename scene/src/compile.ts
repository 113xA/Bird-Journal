import * as THREE from 'three';

/**
 * Goes through some drawings in which nothing is drawn, so that they only ask for their shaders, and
 * waits until the browser has compiled those beside the page. Left to the real drawing, each shader
 * stops the page for as long as it takes: together many seconds on a tablet.
 */
export async function compiled(
  renderer: THREE.WebGLRenderer,
  drawings: () => void | Promise<unknown>,
): Promise<void> {
  const { render } = renderer;
  renderer.render = (scene, camera) => {
    // Some materials only settle here which shader they need.
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const { geometry, material } = o as THREE.Mesh;
      for (const m of Array.isArray(material) ? material : [material])
        m.onBeforeRender(renderer, scene as THREE.Scene, camera, geometry, o, null as never);
    });
    renderer.compile(scene, camera);
  };
  try {
    await drawings();
  } finally {
    renderer.render = render;
  }
  // Both are missing from the types of three.js.
  const programs = (renderer.info.programs ?? []) as unknown as {
    isReady(): boolean;
    getUniforms(): unknown;
  }[];
  while (!programs.every((p) => p.isReady())) await new Promise((done) => setTimeout(done, 30));
  // Asked now it takes no time. In the middle of a drawing each question waits for the graphics chip.
  for (const program of programs) program.getUniforms();
}
