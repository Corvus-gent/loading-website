import {size, columns, maps} from "./role-tiles.js";

export async function paintRolePoster(canvas, role, url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const ctx = canvas.getContext("2d", {alpha:false});
  if (!ctx) throw new Error("Canvas unavailable");
  const map = atob(maps[role]);
  const across = Math.ceil(canvas.width / size);
  for (let i = 0; i < map.length; i += 2) {
    const tile = map.charCodeAt(i) + 256 * map.charCodeAt(i + 1);
    const cell = i / 2;
    ctx.drawImage(image, (tile % columns) * size, Math.floor(tile / columns) * size,
      size, size, (cell % across) * size, Math.floor(cell / across) * size, size, size);
  }
  canvas.hidden = false;
}
