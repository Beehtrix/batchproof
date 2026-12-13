export function parseHistory(csv) {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  if (header.trim() !== "shiftMinute,vibration")
    throw Error(
      "Expected the header shiftMinute,vibration. Download the sample CSV for the format.",
    );
  if (rows.length < 2 || rows.length > 90)
    throw Error("Supply 2–90 rows from a single operating run.");
  let last = -1;
  return rows.map((row, index) => {
    const fields = row.split(",").map((s) => s.trim());
    const [shiftMinute, vibration] = fields.map(Number);
    if (
      fields.length !== 2 ||
      !/^\d+$/.test(fields[0]) ||
      shiftMinute <= last ||
      shiftMinute > 959
    )
      throw Error(
        "Row " +
          (index + 2) +
          " needs a strictly increasing whole shift minute from 0 to 959.",
      );
    if (
      !/^\d+(\.\d+)?$/.test(fields[1]) ||
      !Number.isFinite(vibration) ||
      vibration <= 0 ||
      vibration > 10000
    )
      throw Error(
        "Row " +
          (index + 2) +
          " needs a positive RMS vibration velocity in mm/s, up to 10000.",
      );
    last = shiftMinute;
    return { shiftMinute, vibration, observedAt: shiftMinute * 60000 };
  });
}

export function demoHistory(type) {
  const baseline = [1, 1.02, 0.98, 1, 1.01, 1, 0.99, 1];
  const recent =
    type === "rising"
      ? [1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8]
      : baseline.slice();
  if (type === "spike") recent[5] = 4.1;
  return [...baseline, ...recent].map((vibration, i) => ({
    vibration,
    shiftMinute: i + 10,
    observedAt: (i + 10) * 60000,
  }));
}
