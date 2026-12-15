// Project the production line onto an isometric grid. All geometry is local.
export function factory() {
  const white = ["#fff", "#ecebff", "#b4b2df"];
  const dark = ["#484780", "#343268", "#211e52"];
  const violet = ["#afa2ff", "#7864ee", "#523dc0"];
  const amber = ["#ffdfab", "#ffb568", "#eb8042"];
  const mint = ["#a4fff0", "#58ddcb", "#299eaa"];
  const point = (x, y, z) =>
    ((x - y) * 0.866).toFixed(1) + "," + ((x + y) / 2 - z);
  function box(x, y, z, w, d, h, colors) {
    const a = point(x, y, z + h),
      b = point(x + w, y, z + h);
    const c = point(x + w, y + d, z + h),
      e = point(x, y + d, z + h);
    const base = point(x + w, y + d, z);
    return (
      '<path fill="' +
      colors[1] +
      '" d="M' +
      e +
      "L" +
      c +
      " " +
      base +
      " " +
      point(x, y + d, z) +
      'Z"/>' +
      '<path fill="' +
      colors[2] +
      '" d="M' +
      c +
      "L" +
      b +
      " " +
      point(x + w, y, z) +
      " " +
      base +
      'Z"/>' +
      '<path fill="' +
      colors[0] +
      '" d="M' +
      a +
      "L" +
      b +
      " " +
      c +
      " " +
      e +
      'Z"/>'
    );
  }
  const repeat = (n, draw) =>
    Array.from({ length: n }, (_, i) => draw(i)).join("");
  function carton(x, y, z) {
    return (
      box(x, y, z, 32, 32, 28, amber) +
      box(x + 12, y, z + 16, 7, 32.5, 12.5, white) +
      box(x + 22, y + 32, z + 4, 7, 0.4, 5, white)
    );
  }
  function tower(x, y) {
    return (
      box(x, y, 0, 68, 64, 9, dark) +
      box(x + 2, y + 2, 9, 64, 60, 68, white) +
      box(x, y, 77, 68, 64, 10, violet) +
      box(x + 7, y + 8, 87, 54, 48, 4, white) +
      repeat(5, (i) => box(x + 19 + i * 6, y + 17, 91, 3, 28, 1, dark)) +
      box(x + 7, y + 62, 31, 49, 2, 36, dark) +
      repeat(3, (i) =>
        box(x + 13, y + 64, 55 - i * 7, 29 - i * 6, 1, 3, mint),
      ) +
      box(x + 54, y + 6, 91, 6, 6, 9, dark) +
      box(x + 54, y + 6, 100, 6, 6, 12, mint)
    );
  }
  let line =
    box(-135, -92, -17, 302, 200, 12, violet) +
    box(-135, -92, -5, 302, 200, 5, white);
  line += tower(-117, -78) + tower(-35, -78);
  line +=
    box(60, -67, 0, 74, 64, 39, dark) + box(60, -67, 39, 74, 64, 7, white);
  line += carton(67, -57, 46) + carton(100, -57, 46);
  line += repeat(4, (i) => box(-119 + i * 85, 25, 0, 9, 57, 28, dark));
  line +=
    box(-132, 22, 28, 296, 63, 14, violet) +
    box(-132, 24, 42, 296, 59, 4, dark);
  line += repeat(37, (i) => box(-130 + i * 8, 27, 46, 4, 53, 1, white));
  line += box(-53, 13, 0, 48, 11, 133, white);
  line +=
    '<g class="cartons">' +
    repeat(4, (i) => carton(-121 + i * 72, 37, 47)) +
    "</g>";
  line +=
    '<g class="piston">' +
    box(-47, 36, 85, 36, 35, 9, dark) +
    box(-37, 45, 94, 16, 16, 30, white) +
    "</g>";
  line +=
    box(-53, 85, 0, 48, 12, 133, white) +
    box(-57, 10, 124, 56, 90, 23, violet) +
    box(-53, 15, 147, 48, 80, 5, white) +
    box(-48, 97, 77, 38, 3, 31, dark) +
    box(-43, 100, 88, 27, 1, 13, mint) +
    repeat(3, (i) => box(-43 + i * 8, 100, 81, 4, 1, 4, white));
  return (
    '<svg viewBox="-212 -205 462 377" xmlns="http://www.w3.org/2000/svg">' +
    line +
    "</svg>"
  );
}
