// Accept tab-separated spreadsheet rows or one CSV record per line.
export function columns(line: string, separator: "," | ";" = ",") {
  if (line.includes("\t")) return line.split("\t").map((f) => f.trim());
  const result = [];
  let quoted = false,
    current = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === separator && !quoted) {
      result.push(current.trim());
      current = "";
    } else current += c;
  }
  if (quoted) return [];
  return [...result, current.trim()];
}
