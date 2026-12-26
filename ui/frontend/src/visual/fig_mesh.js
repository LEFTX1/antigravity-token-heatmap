// Dynamic holder for the Blender fig tree mesh, lazily fetched from Rust MCP server (#33)
export let figMesh = '';

export function setFigMesh(b64) {
  if (typeof b64 === 'string' && b64.length > 0) {
    figMesh = b64;
  }
}

export function hasFigMesh() {
  return figMesh.length > 0;
}
