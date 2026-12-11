function cleanCell(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function splitLine(line, separator) {
  if (separator === '\t') return line.split('\t').map(cleanCell);
  return line.trim().split(/\s{2,}/).map(cleanCell);
}

export function inferVisualRows(fragments) {
  if (!Array.isArray(fragments) || fragments.length < 4) return null;
  const ordered = fragments
    .filter(item => item && cleanCell(String(item.text ?? '')) && Number.isFinite(item.left) && Number.isFinite(item.top) && Number.isFinite(item.right))
    .sort((a, b) => a.top - b.top || a.left - b.left);
  const lines = [];
  for (const fragment of ordered) {
    let line = lines.find(candidate => Math.abs(candidate.top - fragment.top) <= 5);
    if (!line) {
      line = { top: fragment.top, fragments: [] };
      lines.push(line);
    }
    line.fragments.push(fragment);
  }

  const splitLines = lines.map(line => {
    const cells = [];
    for (const fragment of line.fragments.sort((a, b) => a.left - b.left)) {
      const value = cleanCell(String(fragment.text));
      if (!value) continue;
      const previous = cells.at(-1);
      const gap = previous ? fragment.left - previous.right : Infinity;
      if (previous && gap <= 22) {
        previous.text = cleanCell(`${previous.text} ${value}`);
        previous.right = Math.max(previous.right, fragment.right);
      } else {
        cells.push({ text: value, right: fragment.right });
      }
    }
    return cells.map(cell => cell.text);
  });

  const tabularLines = splitLines.filter(cells => cells.length >= 2);
  if (tabularLines.length < 2) return null;
  const width = Math.max(...tabularLines.map(cells => cells.length));
  return tabularLines.map(cells => [...cells, ...Array(Math.max(0, width - cells.length)).fill('')]);
}

export function parseSelection(input) {
  const text = String(input ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return { rows: [], confidence: 'low', message: 'Select some text first.' };

  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  const tabbed = lines.some(line => line.includes('\t'));
  const spaced = lines.filter(line => /\s{2,}/.test(line)).length;

  if (tabbed) {
    const rows = lines.map(line => splitLine(line, '\t'));
    const width = Math.max(...rows.map(row => row.length));
    const normalized = rows.map(row => [...row, ...Array(Math.max(0, width - row.length)).fill('')]);
    return { rows: normalized, confidence: 'high', message: 'Columns were inferred from separated text. Review before copying.' };
  }

  const amountPattern = /^(.*\S)\s+((?:[$€£¥]\s*)?-?\d[\d,]*(?:\.\d{1,2})?)$/;
  const amountRows = lines.map(line => line.match(amountPattern));
  const matchedAmounts = amountRows.filter(Boolean).length;
  if (matchedAmounts >= 2) {
    const explicitHeaderIndex = lines.findIndex((line, index) =>
      !amountRows[index] && /repository|name|usage|label/i.test(line) && /amount|gross|cost|total/i.test(line)
    );
    const simpleHeaderIndex = explicitHeaderIndex < 0
      ? lines.findIndex((line, index) => !amountRows[index] && /^(repository|name|usage|label)$/i.test(line))
      : -1;
    const hasHeader = explicitHeaderIndex >= 0 || simpleHeaderIndex >= 0;
    const headerIndex = explicitHeaderIndex >= 0 ? explicitHeaderIndex : simpleHeaderIndex;
    const startIndex = hasHeader ? headerIndex : 0;
    const followingHeaderIndex = simpleHeaderIndex >= 0 && /amount|gross|cost|total/i.test(lines[simpleHeaderIndex + 1] ?? '')
      ? simpleHeaderIndex + 1
      : -1;
    const rows = lines.slice(startIndex).flatMap((line, offset) => {
      const index = startIndex + offset;
      if (index === followingHeaderIndex) return [];
      if (hasHeader && index === headerIndex) {
        const amountLabel = followingHeaderIndex >= 0 ? lines[followingHeaderIndex] : /gross/i.test(line) ? 'Gross amount' : 'Amount';
        return [['Repository', /gross/i.test(amountLabel) ? 'Gross amount' : 'Amount']];
      }
      const match = amountRows[index];
      return match ? [[cleanCell(match[1]), cleanCell(match[2])]] : [[cleanCell(line)]];
    });
    return {
      rows,
      confidence: explicitHeaderIndex >= 0 && spaced >= Math.min(2, lines.length) ? 'high' : 'medium',
      message: 'Repeated trailing numeric values look like a right-hand amount column. Review this inferred split.'
    };
  }

  if (spaced >= Math.min(2, lines.length)) {
    const rows = lines.map(line => splitLine(line, 'spaces'));
    const width = Math.max(...rows.map(row => row.length));
    const normalized = rows.map(row => [...row, ...Array(Math.max(0, width - row.length)).fill('')]);
    return { rows: normalized, confidence: 'high', message: 'Columns were inferred from separated text. Review before copying.' };
  }

  return {
    rows: lines.map(line => [cleanCell(line)]),
    confidence: lines.length > 1 ? 'low' : 'medium',
    message: lines.length > 1
      ? 'This selection has line breaks but no clear column boundaries. It is shown as one column; edit the preview if needed.'
      : 'No row or column boundaries were detected. Edit the preview if this should be a table.'
  };
}

export function rowsToCsv(rows) {
  return rows.map(row => row.map(value => {
    const cell = String(value ?? '');
    return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  }).join(',')).join('\r\n');
}
